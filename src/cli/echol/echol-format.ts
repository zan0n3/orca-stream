// `orca echol` results as text: channels, messages and the bots' answers.
import type { Bot } from '../../shared/bot-types'
import type { BotGroup, BotGroupMessage } from '../../shared/bots/bot-group'
import { ago, oneLine } from '../workspaces/worktree-ps-format'
import { echolChannelLabel } from './echol-channel-resolution'
import { echolMessageAnswers, type EcholAnswer } from './echol-post-answers'

type BotNames = ReadonlyMap<string, string>

export function echolBotNames(bots: readonly Pick<Bot, 'id' | 'name'>[]): BotNames {
  return new Map(bots.map((bot) => [bot.id, bot.name]))
}

/** Each bot in the channel: this computer's by name, a paired computer's with where it runs. */
export function echolChannelBots(group: BotGroup, names: BotNames): string[] {
  return [
    ...group.members.map((member) => names.get(member.botId) ?? member.botId),
    ...(group.remoteMembers ?? []).map((member) => `${member.name} (${member.computer})`)
  ]
}

export function echolReplyModeText(group: BotGroup, names: BotNames): string {
  const mode = group.replyMode
  if (mode.kind === 'all') {
    return 'every bot answers'
  }
  if (mode.kind === 'mentions') {
    return 'only @mentioned bots answer'
  }
  return `${names.get(mode.botId) ?? mode.botId} answers unless you @mention others`
}

export function formatEcholChannels(
  groups: readonly BotGroup[],
  names: BotNames,
  now = Date.now()
): string {
  if (groups.length === 0) {
    return 'No channels yet. Make one with `orca echol create --name <name> --bot <bot>`.'
  }
  return groups
    .map((group) => {
      const latest = group.latest
      const said = latest ? oneLine(latest.text) : null
      return [
        `${echolChannelLabel(group)}  id: ${group.id}`,
        `  bots: ${echolChannelBots(group, names).join(', ') || 'none'}`,
        `  replies: ${echolReplyModeText(group, names)}`,
        ...(group.threads?.length ? [`  threads: ${group.threads.length}`] : []),
        ...(latest && said
          ? [`  latest: ${latest.authorName ?? 'You'}: ${said}  (${ago(latest.at, now)})`]
          : [])
      ].join('\n')
    })
    .join('\n\n')
}

const STATE_WORDS: Record<Exclude<EcholAnswer['state'], 'answered'>, string> = {
  working: 'still working…',
  'no-reply': '(ended without a reply)',
  failed: 'failed',
  stopped: '(stopped)'
}

function answerName(answer: EcholAnswer): string {
  return answer.computer ? `${answer.botName} (${answer.computer})` : answer.botName
}

/** One bot's answer: its name, then its words indented beneath. */
export function formatEcholAnswer(answer: EcholAnswer, indent = ''): string {
  if (answer.state === 'answered' && answer.text) {
    const body = answer.text
      .split('\n')
      .map((line) => `${indent}  ${line}`)
      .join('\n')
    return `${indent}${answerName(answer)}:\n${body}`
  }
  const words = STATE_WORDS[answer.state === 'answered' ? 'no-reply' : answer.state]
  return `${indent}${answerName(answer)}: ${words}${answer.error ? `: ${answer.error}` : ''}`
}

function messageAuthor(message: BotGroupMessage): string {
  return message.author.kind === 'owner' ? 'You' : message.author.name
}

function formatMessage(message: BotGroupMessage, now: number): string {
  const when = ago(message.createdAt, now)
  const images = message.images?.length ? `  [${message.images.length} image(s)]` : ''
  const head = `${messageAuthor(message)}${when ? `  ${when}` : ''}  id: ${message.id}`
  const text = message.text
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n')
  return [
    head,
    ...(message.text ? [text + images] : images ? [images.trim()] : []),
    ...echolMessageAnswers(message).map((answer) => formatEcholAnswer(answer, '  '))
  ].join('\n')
}

export function formatEcholMessages(
  group: BotGroup,
  threadId: string | undefined,
  messages: readonly BotGroupMessage[],
  now = Date.now()
): string {
  const room = threadId
    ? `${echolChannelLabel(group)}, thread ${threadId}`
    : echolChannelLabel(group)
  if (messages.length === 0) {
    return `No messages in ${room} yet.`
  }
  return [`${room}, oldest first:`, ...messages.map((message) => formatMessage(message, now))].join(
    '\n\n'
  )
}

export function formatEcholThreads(group: BotGroup, now = Date.now()): string {
  const threads = group.threads ?? []
  if (threads.length === 0) {
    return `${echolChannelLabel(group)} has no threads. Start one with \`orca echol new-thread --channel ${group.id}\`.`
  }
  return threads
    .map(
      (thread) =>
        `${thread.id}  ${thread.title ? JSON.stringify(thread.title) : '(untitled)'}  started ${ago(thread.createdAt, now)}`
    )
    .join('\n')
}
