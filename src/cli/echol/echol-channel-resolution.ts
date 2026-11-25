// Finds the channel, thread, bots and reply mode an `orca echol` command names; every Echol channel
// is a bot group.
import type { Bot } from '../../shared/bot-types'
import type { BotGroup, BotGroupReplyMode } from '../../shared/bots/bot-group'
import { RuntimeClientError } from '../runtime/connection/types'
import { matchBot } from '../bots/bot'

export function echolChannelLabel(group: Pick<BotGroup, 'name'>): string {
  return `#${group.name}`
}

/** A channel name as typed, with the `#` people write before it dropped. */
export function echolChannelName(typed: string): string {
  return typed.trim().replace(/^#/, '').trim()
}

/** The channel `selector` names: its exact id, else its name in any case, `#` optional. */
export function resolveEcholChannel<T extends Pick<BotGroup, 'id' | 'name'>>(
  groups: readonly T[],
  selector: string
): T {
  const byId = groups.find((group) => group.id === selector)
  if (byId) {
    return byId
  }
  const key = echolChannelName(selector).toLowerCase()
  const named = groups.filter((group) => group.name.toLowerCase() === key)
  if (named.length === 1) {
    return named[0]
  }
  if (named.length > 1) {
    throw new RuntimeClientError(
      'invalid_argument',
      `${named.length} channels are named ${echolChannelLabel(named[0])}. Pass one's id instead: ${named.map((group) => group.id).join(', ')}`
    )
  }
  throw new RuntimeClientError(
    'invalid_argument',
    groups.length === 0
      ? `No channel named ${selector}: there are no channels yet. Make one with \`orca echol create\`.`
      : `No channel named ${selector}. Channels: ${groups.map(echolChannelLabel).join(', ')}`
  )
}

/** The thread `threadId` names in `group`; absent is the channel's main room. */
export function resolveEcholThread(
  group: BotGroup,
  threadId: string | undefined
): string | undefined {
  if (threadId === undefined || group.threads?.some((thread) => thread.id === threadId)) {
    return threadId
  }
  throw new RuntimeClientError(
    'invalid_argument',
    `${echolChannelLabel(group)} has no thread ${threadId}. List them with \`orca echol threads --channel ${group.id}\`.`
  )
}

/** Each bot the selectors name, once, in the order given. */
export function resolveEcholBots<T extends Pick<Bot, 'id' | 'name'>>(
  bots: readonly T[],
  selectors: readonly string[]
): T[] {
  const found: T[] = []
  for (const selector of selectors) {
    const bot = matchBot(bots, selector)
    if (!bot) {
      throw new RuntimeClientError(
        'invalid_argument',
        bots.length === 0
          ? `No bot named ${selector}: this computer has no bots.`
          : `No bot named ${selector}. Bots: ${bots.map((entry) => entry.name).join(', ')}`
      )
    }
    if (!found.includes(bot)) {
      found.push(bot)
    }
  }
  return found
}

/** `--reply all|mentions|<bot>`: who answers a post that @mentions no one. The bot must be a member. */
export function parseEcholReplyMode<T extends Pick<Bot, 'id' | 'name'>>(
  value: string,
  members: readonly T[]
): BotGroupReplyMode {
  const key = value.trim().toLowerCase()
  if (key === 'all') {
    return { kind: 'all' }
  }
  if (key === 'mentions') {
    return { kind: 'mentions' }
  }
  const bot = matchBot(members, value.trim())
  if (!bot) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--reply takes all, mentions, or a bot in the channel (${members.map((member) => member.name).join(', ')}); got ${value}`
    )
  }
  return { kind: 'bot', botId: bot.id }
}
