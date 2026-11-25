import type { BotGroup } from '../../../src/shared/bots/bot-group'
import { botGroupMemberBots, botGroupRowLine } from '../../../src/shared/bots/bot-sidebar-entries'
import type { EcholChannelMeta } from '../../../src/shared/echol/echol-types'
import { mobileBotAvatarSource, type MobileBotAvatarSource } from '../bots/host-bot-row-facts'
import type { PhoneBot } from '../bots/host-bots-operations'

export type EcholChannelFace = { id: string; name: string; avatar: MobileBotAvatarSource }

/** One channel as the phone's Echol list draws it: a bot group plus the desktop's Echol facts. */
export type EcholChannelRow = {
  group: BotGroup
  faces: EcholChannelFace[]
  topic: string | null
  /** The newest post's line, else the topic, else who is in it. */
  preview: string
  /** When the channel last moved: its newest post, else when it was made. */
  activityAt: number
  latestAt: number | null
  unread: boolean
  starred: boolean
  muted: boolean
}

/** Channels newest activity first; a bot's post the owner hasn't seen on the desktop is unread. */
export function echolChannelRows(input: {
  groups: readonly BotGroup[]
  bots: readonly PhoneBot[]
  meta: Readonly<Record<string, EcholChannelMeta>>
  ownerName: string
}): EcholChannelRow[] {
  return input.groups
    .map((group) => {
      const meta = input.meta[group.id] ?? {}
      const faces: EcholChannelFace[] = [
        ...botGroupMemberBots(group, input.bots).map((bot) => ({
          id: bot.id,
          name: bot.name,
          avatar: mobileBotAvatarSource(bot)
        })),
        ...(group.remoteMembers ?? []).map((bot) => ({
          id: `${bot.environmentId}:${bot.botId}`,
          name: bot.name,
          avatar: mobileBotAvatarSource(bot)
        }))
      ]
      const topic = meta.topic?.trim() || null
      const line = botGroupRowLine(group, faces, input.ownerName)
      const muted = meta.muted === true
      const latest = group.latest ?? null
      return {
        group,
        faces,
        topic,
        preview: latest ? line.text : (topic ?? line.text),
        activityAt: latest?.at ?? group.createdAt,
        latestAt: latest?.at ?? null,
        unread:
          !muted &&
          latest !== null &&
          latest.authorName !== null &&
          latest.at > (meta.lastReadAt ?? 0),
        starred: meta.starred === true,
        muted
      }
    })
    .sort((a, b) => b.activityAt - a.activityAt || a.group.name.localeCompare(b.group.name))
}
