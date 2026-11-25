// `orca echol …`: Echol channels from a terminal. Each channel is a bot group, used through the
// same bots.groups.* calls the desktop makes, as the owner.
import { randomUUID } from 'node:crypto'
import type { BotGroup, BotGroupMessage } from '../../shared/bots/bot-group'
import { BotNameSchema } from '../../shared/bot-types'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import {
  getOptionalPositiveIntegerFlag,
  getOptionalNumberFlag,
  getOptionalStringFlag,
  getRepeatedStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { readTextOrFileFlag } from '../arguments/command-body-input'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import type { RuntimeRpcSuccess } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { callBots, type BotsListResult } from '../bots/bot'
import {
  echolChannelLabel,
  echolChannelName,
  parseEcholReplyMode,
  resolveEcholBots,
  resolveEcholChannel,
  resolveEcholThread
} from './echol-channel-resolution'
import {
  echolBotNames,
  echolChannelBots,
  formatEcholAnswer,
  formatEcholChannels,
  formatEcholMessages,
  formatEcholThreads
} from './echol-format'
import { echolMessageAnswers, waitForEcholAnswers } from './echol-post-answers'

type Client = HandlerContext['client']
type ReadResult = { group: BotGroup; messages: BotGroupMessage[]; hasEarlier: boolean }

const DEFAULT_READ_LIMIT = 20
const DEFAULT_WAIT_SECONDS = 300
const MAX_WAIT_SECONDS = 3_600
/** A page is 40 messages; a read never walks further back than this many. */
const MAX_READ_PAGES = 25

function listChannels(client: Client) {
  return callBots<{ groups: BotGroup[] }>(client, 'bots.groups.list')
}

async function listBots(client: Client): Promise<BotsListResult['bots']> {
  return (await callBots<BotsListResult>(client, 'bots.list')).result.bots
}

/** The channel `--channel` names, with the listing it was found in. */
async function channelFlag(client: Client, flags: HandlerContext['flags']) {
  const listing = await listChannels(client)
  const group = resolveEcholChannel(listing.result.groups, getRequiredStringFlag(flags, 'channel'))
  return { group, listing }
}

/** The room's messages, oldest first, walking back a page at a time until `enough` says so. */
async function readRoom(
  client: Client,
  group: BotGroup,
  threadId: string | undefined,
  enough: (messages: readonly BotGroupMessage[]) => boolean
): Promise<RuntimeRpcSuccess<ReadResult>> {
  let messages: BotGroupMessage[] = []
  let beforeSequence: number | undefined
  for (let page = 0; ; page += 1) {
    const response = await callBots<ReadResult>(client, 'bots.groups.read', {
      groupId: group.id,
      ...(threadId ? { threadId } : {}),
      ...(beforeSequence !== undefined ? { beforeSequence } : {}),
      replies: true
    })
    const { result } = response
    messages = [...result.messages, ...messages]
    const oldest = result.messages[0]
    if (!result.hasEarlier || !oldest || enough(messages) || page + 1 >= MAX_READ_PAGES) {
      return { ...response, result: { ...result, messages } }
    }
    beforeSequence = oldest.sequence
  }
}

function waitSeconds(flags: HandlerContext['flags']): number | null {
  const timeout = getOptionalNumberFlag(flags, 'timeout')
  if (!flags.has('wait')) {
    if (timeout !== undefined) {
      throw new RuntimeClientError('invalid_argument', '--timeout only goes with --wait')
    }
    return null
  }
  if (timeout !== undefined && (timeout <= 0 || timeout > MAX_WAIT_SECONDS)) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--timeout takes seconds, more than 0 and at most ${MAX_WAIT_SECONDS}`
    )
  }
  return timeout ?? DEFAULT_WAIT_SECONDS
}

async function saveMembers(
  client: Client,
  group: BotGroup,
  botIds: string[],
  done: (group: BotGroup) => string,
  json: boolean
): Promise<void> {
  if (botIds.length === 0) {
    throw new RuntimeClientError(
      'invalid_argument',
      `A channel keeps at least one bot of this computer. To end ${echolChannelLabel(group)}, delete it in Orca.`
    )
  }
  const response = await callBots<{ group: BotGroup }>(client, 'bots.groups.update', {
    groupId: group.id,
    revision: group.revision,
    botIds
  })
  printResult(response, json, (value) => done(value.group))
}

export const ECHOL_HANDLERS: Record<string, CommandHandler> = {
  'echol channels': async ({ client, json }) => {
    const [response, bots] = await Promise.all([listChannels(client), listBots(client)])
    printResult(response, json, (value) => formatEcholChannels(value.groups, echolBotNames(bots)))
  },
  'echol create': async ({ flags, client, json }) => {
    const parsed = BotNameSchema.safeParse(echolChannelName(getRequiredStringFlag(flags, 'name')))
    if (!parsed.success) {
      throw new RuntimeClientError(
        'invalid_argument',
        `--name: ${parsed.error.issues[0]?.message ?? 'not a channel name'}`
      )
    }
    const selectors = getRepeatedStringFlag(flags, 'bot')
    if (selectors.length === 0) {
      throw new RuntimeClientError('invalid_argument', 'Name at least one bot with --bot')
    }
    const bots = resolveEcholBots(await listBots(client), selectors)
    const reply = getOptionalStringFlag(flags, 'reply')
    const replyMode = reply === undefined ? undefined : parseEcholReplyMode(reply, bots)
    const created = await callBots<{ group: BotGroup }>(client, 'bots.groups.create', {
      name: parsed.data,
      botIds: bots.map((bot) => bot.id)
    })
    // Create takes no reply mode; a new channel starts with its first bot answering.
    const response = replyMode
      ? await callBots<{ group: BotGroup }>(client, 'bots.groups.update', {
          groupId: created.result.group.id,
          revision: created.result.group.revision,
          replyMode
        })
      : created
    const names = echolBotNames(bots)
    printResult(
      response,
      json,
      ({ group }) =>
        `Made ${echolChannelLabel(group)} (id: ${group.id}) with ${echolChannelBots(group, names).join(', ')}.\nPost in it: orca echol post --channel ${group.id} --text "<text>" --wait`
    )
  },
  'echol post': async ({ flags, client, json, cwd }) => {
    const wait = waitSeconds(flags)
    const text = await readTextOrFileFlag(flags, cwd, 'text', true)
    if (!text?.trim()) {
      throw new RuntimeClientError('invalid_argument', 'The message is empty')
    }
    const { group } = await channelFlag(client, flags)
    const threadId = resolveEcholThread(group, getOptionalStringFlag(flags, 'thread'))
    const sent = await callBots<{ message: BotGroupMessage }>(client, 'bots.groups.send', {
      groupId: group.id,
      revision: group.revision,
      ...(threadId ? { threadId } : {}),
      messageId: randomUUID(),
      text
    })
    const post = sent.result.message
    const asked = echolMessageAnswers(post)
    const label = echolChannelLabel(group)
    if (wait === null || asked.length === 0) {
      printResult(sent, json, () =>
        asked.length === 0
          ? `Posted to ${label} (id: ${post.id}). No bot was asked: in this channel only @mentioned bots answer, so @mention one by name.`
          : `Posted to ${label} (id: ${post.id}). Asked: ${asked.map((answer) => answer.botName).join(', ')}.\nRead their answers: orca echol read --channel ${group.id}${threadId ? ` --thread ${threadId}` : ''}`
      )
      return
    }
    const outcome = await waitForEcholAnswers(
      {
        read: async () =>
          (await readRoom(client, group, threadId, (read) => read[0].sequence <= post.sequence))
            .result.messages,
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        now: Date.now
      },
      post.id,
      wait * 1000
    )
    if (!outcome.done) {
      const working = outcome.answers.filter((answer) => answer.state === 'working')
      const answered = outcome.answers.filter((answer) => answer.state === 'answered')
      throw new RuntimeClientError(
        'wait_timeout',
        `Timed out after ${wait}s waiting for ${working.map((answer) => answer.botName).join(', ')} in ${label}${answered.length ? ` (${answered.map((answer) => answer.botName).join(', ')} answered)` : ''}. The post stands and its answers still land: orca echol read --channel ${group.id}${threadId ? ` --thread ${threadId}` : ''}`,
        { channelId: group.id, messageId: post.id, answers: outcome.answers }
      )
    }
    printResult(
      { ...sent, result: { message: post, answers: outcome.answers } },
      json,
      ({ answers }) => answers.map((answer) => formatEcholAnswer(answer)).join('\n\n')
    )
  },
  'echol read': async ({ flags, client, json }) => {
    const limit = getOptionalPositiveIntegerFlag(flags, 'limit') ?? DEFAULT_READ_LIMIT
    const { group } = await channelFlag(client, flags)
    const threadId = resolveEcholThread(group, getOptionalStringFlag(flags, 'thread'))
    const response = await readRoom(client, group, threadId, (read) => read.length >= limit)
    const messages = response.result.messages.slice(-limit)
    printResult(
      {
        ...response,
        result: {
          channel: { id: group.id, name: group.name },
          threadId: threadId ?? null,
          messages
        }
      },
      json,
      (value) => formatEcholMessages(group, threadId, value.messages)
    )
  },
  'echol add-bot': async ({ flags, client, json }) => {
    const { group } = await channelFlag(client, flags)
    const bots = await listBots(client)
    const added = resolveEcholBots(bots, getRepeatedStringFlag(flags, 'bot'))
    const current = group.members.map((member) => member.botId)
    const fresh = added.filter((bot) => !current.includes(bot.id))
    if (added.length === 0 || fresh.length === 0) {
      throw new RuntimeClientError(
        'invalid_argument',
        added.length === 0
          ? 'Name the bot to add with --bot'
          : `${added.map((bot) => bot.name).join(', ')} already in ${echolChannelLabel(group)}`
      )
    }
    const names = echolBotNames(bots)
    await saveMembers(
      client,
      group,
      [...current, ...fresh.map((bot) => bot.id)],
      (saved) =>
        `Added ${fresh.map((bot) => bot.name).join(', ')} to ${echolChannelLabel(saved)}. Bots: ${echolChannelBots(saved, names).join(', ')}.`,
      json
    )
  },
  'echol remove-bot': async ({ flags, client, json }) => {
    const { group } = await channelFlag(client, flags)
    const bots = await listBots(client)
    const removed = resolveEcholBots(bots, getRepeatedStringFlag(flags, 'bot'))
    const current = group.members.map((member) => member.botId)
    const leaving = removed.filter((bot) => current.includes(bot.id))
    if (leaving.length === 0) {
      throw new RuntimeClientError(
        'invalid_argument',
        removed.length === 0
          ? 'Name the bot to remove with --bot'
          : `${removed.map((bot) => bot.name).join(', ')} not in ${echolChannelLabel(group)}`
      )
    }
    const names = echolBotNames(bots)
    await saveMembers(
      client,
      group,
      current.filter((id) => !leaving.some((bot) => bot.id === id)),
      (saved) =>
        `Removed ${leaving.map((bot) => bot.name).join(', ')} from ${echolChannelLabel(saved)}. Bots: ${echolChannelBots(saved, names).join(', ')}.`,
      json
    )
  },
  'echol threads': async ({ flags, client, json }) => {
    const { group, listing } = await channelFlag(client, flags)
    printResult(
      {
        ...listing,
        result: { channel: { id: group.id, name: group.name }, threads: group.threads ?? [] }
      },
      json,
      () => formatEcholThreads(group)
    )
  },
  'echol new-thread': async ({ flags, client, json }) => {
    const { group } = await channelFlag(client, flags)
    const title = getOptionalStringFlag(flags, 'title')?.trim()
    const response = await callBots<{ group: BotGroup; threadId: string }>(
      client,
      'bots.groups.newThread',
      { groupId: group.id, ...(title ? { title: title.slice(0, 80) } : {}) }
    )
    printResult(
      response,
      json,
      ({ threadId }) =>
        `Started thread ${threadId} in ${echolChannelLabel(group)}.\nPost in it: orca echol post --channel ${group.id} --thread ${threadId} --text "<text>"`
    )
  }
}
