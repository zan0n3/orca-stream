import type { BotChangeKind } from '../../../src/shared/bots/bot-change-scope'
import type { BotGroup } from '../../../src/shared/bots/bot-group'
import { groupList } from '../bots/bot-group-operations'
import type { PhoneBot } from '../bots/host-bots-operations'
import { hostBotsKey, readHostBots } from '../bots/host-bots-read'
import type { NO_HOST_LIST_INPUT } from '../host-screen/catalog/host-list-queries'
import { defineHostQuery } from '../query/host-query'
import { echolChannelsSettingsRead, type EcholChannelsMeta } from './echol-settings-operations'

const ECHOL_REFRESH_FLOOR_MS = 2000
// A new post, a renamed or re-membered group, or a bot's new face changes a channel row.
const ROW_KINDS: ReadonlySet<BotChangeKind> = new Set(['groups', 'bot'])

export type EcholChannelsRead = {
  groups: readonly BotGroup[]
  bots: readonly PhoneBot[]
  meta: EcholChannelsMeta
}

/** The paired computer's bot groups (Echol's channels), its bots for their faces, and its Echol facts. */
export const echolChannelsQuery = defineHostQuery<typeof NO_HOST_LIST_INPUT, EcholChannelsRead>({
  family: 'echol.channels',
  fetch: async (client, _target, _input, _previous, { hostId }) => {
    const [groups, bots, settings] = await Promise.all([
      groupList.request(client, undefined).then((reply) => groupList.interpret(reply).groups),
      readHostBots(client, hostBotsKey(hostId)),
      echolChannelsSettingsRead.request(client).catch(() => null)
    ])
    const meta = settings ? echolChannelsSettingsRead.interpret(settings) : null
    return {
      groups,
      bots: bots.kind === 'bots' ? bots.bots : [],
      meta: meta?.accepted ? meta.value : {}
    }
  },
  staleTime: ECHOL_REFRESH_FLOOR_MS,
  refetchOnWindowFocus: true,
  signal: {
    events: ['botsChanged', 'settingsChanged'],
    floorMs: ECHOL_REFRESH_FLOOR_MS,
    matches: (event) =>
      event.type === 'settingsChanged'
        ? !Array.isArray(event.keys) || event.keys.includes('echolChannels')
        : event.type !== 'botsChanged' ||
          !event.kinds ||
          event.kinds.some((kind) => ROW_KINDS.has(kind))
  }
})
