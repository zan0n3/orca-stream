// Slack-style channel names over bot-group names: lowercase words joined by hyphens.
import { BotNameSchema, BOT_NAME_MAX_LENGTH } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'

export const ECHOL_CHANNEL_NAME_MAX_LENGTH = BOT_NAME_MAX_LENGTH

export type EcholChannelNameProblem = 'empty' | 'characters' | 'tooLong' | 'taken'

/** What the field holds as the user types: no leading `#`, lowercase, spaces as hyphens. */
export function typedEcholChannelName(input: string): string {
  return input
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .slice(0, ECHOL_CHANNEL_NAME_MAX_LENGTH)
}

/** The name as saved: no hyphens or underscores at either end. */
export function finalEcholChannelName(input: string): string {
  return typedEcholChannelName(input.trim()).replace(/^[-_]+|[-_]+$/g, '')
}

export function echolChannelNameProblem(
  input: string,
  groups: readonly Pick<BotGroup, 'id' | 'name'>[],
  ownId?: string
): EcholChannelNameProblem | null {
  const name = finalEcholChannelName(input)
  if (!name) {
    return 'empty'
  }
  if (name.length > ECHOL_CHANNEL_NAME_MAX_LENGTH) {
    return 'tooLong'
  }
  if (!/^[\p{Ll}\p{Lo}\p{Lm}\p{N}_-]+$/u.test(name) || !BotNameSchema.safeParse(name).success) {
    return 'characters'
  }
  const taken = groups.some(
    (group) => group.id !== ownId && group.name.trim().toLowerCase() === name
  )
  return taken ? 'taken' : null
}
