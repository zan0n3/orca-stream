import type { BotGroup } from '../bots/bot-group'

/** Echol-only facts about a channel; the channel itself is a bot group. Stored in settings by group id. */
export type EcholChannelMeta = {
  topic?: string
  starred?: boolean
  muted?: boolean
  /** Epoch ms of the newest message the owner has seen in this channel. */
  lastReadAt?: number
}

/** A bot group as Echol's channel list shows it. */
export type EcholChannelSummary = {
  id: string
  name: string
  topic: string | null
  group: BotGroup
  memberBotIds: string[]
  latest: NonNullable<BotGroup['latest']> | null
  unread: boolean
  starred: boolean
  muted: boolean
}
