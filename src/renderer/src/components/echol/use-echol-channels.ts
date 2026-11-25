// CONTRACT (owner: data agent). Replace the stub bodies; keep the exported names and signatures.
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useBotGroups } from '@/lib/bot-group-list'
import { readBotHostIds } from '@/lib/bot-catalog-snapshot'
import {
  hasListedLocalBotGroups,
  readBotGroups,
  subscribeToBotGroupChanges
} from '@/lib/bot-group-catalog-snapshot'
import { botGroupRemoteKey, type BotGroup } from '../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { EcholChannelMeta, EcholChannelSummary } from '../../../../shared/echol/echol-types'
import { editEcholMetaMap, readEcholMetaMap, useEcholMetaMap } from './echol-data-meta-store'

const NO_META: EcholChannelMeta = {}
const META_KEYS = ['topic', 'starred', 'muted', 'lastReadAt'] as const

// Summaries kept per group record, so an unchanged channel keeps its identity across recomputes.
const summaries = new WeakMap<BotGroup, { meta: EcholChannelMeta; summary: EcholChannelSummary }>()

function summarize(group: BotGroup, meta: EcholChannelMeta): EcholChannelSummary {
  const cached = summaries.get(group)
  if (cached?.meta === meta) {
    return cached.summary
  }
  const latest = group.latest ?? null
  const summary: EcholChannelSummary = {
    id: group.id,
    name: group.name,
    topic: meta.topic?.trim() ? meta.topic : null,
    group,
    // Remote members as mention keys: their bot ids are unique only per computer.
    memberBotIds: [
      ...group.members.map((member) => member.botId),
      ...(group.remoteMembers ?? []).map(botGroupRemoteKey)
    ],
    latest,
    // The owner's own post (authorName null) is never news to them.
    unread: latest !== null && latest.authorName !== null && latest.at > (meta.lastReadAt ?? 0),
    starred: meta.starred === true,
    muted: meta.muted === true
  }
  summaries.set(group, { meta, summary })
  return summary
}

function compareChannels(a: EcholChannelSummary, b: EcholChannelSummary): number {
  if (a.starred !== b.starred) {
    return a.starred ? -1 : 1
  }
  const activity = (b.latest?.at ?? b.group.createdAt) - (a.latest?.at ?? a.group.createdAt)
  if (activity !== 0) {
    return activity
  }
  const order =
    (a.group.sidebarOrder ?? Number.MAX_SAFE_INTEGER) -
    (b.group.sidebarOrder ?? Number.MAX_SAFE_INTEGER)
  return order !== 0 ? order : a.id.localeCompare(b.id)
}

// A paired web window lists no groups of its own computer; any listed group means it has read.
const readListed = (): boolean => hasListedLocalBotGroups() || readBotGroups().length > 0

export function useEcholChannels(): { channels: EcholChannelSummary[]; ready: boolean } {
  const groups = useBotGroups()
  const meta = useEcholMetaMap()
  const ready = useSyncExternalStore(subscribeToBotGroupChanges, readListed, readListed)
  const channels = useMemo(
    () => groups.map((group) => summarize(group, meta[group.id] ?? NO_META)).sort(compareChannels),
    [groups, meta]
  )
  useEffect(() => {
    if (ready) {
      pruneMissingChannels(groups)
    }
  }, [ready, groups])
  return useMemo(() => ({ channels, ready }), [channels, ready])
}

export function useEcholChannel(channelId: string | null): EcholChannelSummary | null {
  const { channels } = useEcholChannels()
  return useMemo(
    () => (channelId ? (channels.find((channel) => channel.id === channelId) ?? null) : null),
    [channels, channelId]
  )
}

export function updateEcholChannelMeta(channelId: string, patch: Partial<EcholChannelMeta>): void {
  if (!channelId) {
    return
  }
  editEcholMetaMap((map) => {
    const previous = map[channelId] ?? NO_META
    const next = { ...previous, ...patch }
    const changed = META_KEYS.some((key) => key in patch && next[key] !== previous[key])
    return changed ? { ...map, [channelId]: next } : null
  })
}

/** Marks everything up to `at` (default: now) as seen. */
export function markEcholChannelRead(channelId: string, at?: number): void {
  const seen = readEcholMetaMap()[channelId]?.lastReadAt ?? 0
  const latest = readBotGroups().find((group) => group.id === channelId)?.latest
  // Write only when something unseen is behind the mark, so a view calling this per render is free.
  if (latest ? seen >= latest.at : seen > 0) {
    return
  }
  const mark = at ?? Date.now()
  if (mark > seen) {
    updateEcholChannelMeta(channelId, { lastReadAt: mark })
  }
}

/** Drops a channel's Echol settings, as when its group is deleted. */
export function forgetEcholChannel(channelId: string): void {
  editEcholMetaMap((map) => {
    if (!(channelId in map)) {
      return null
    }
    const { [channelId]: _gone, ...rest } = map
    return rest
  })
}

/** Prunes settings for groups gone from this computer's list. Only while this computer is the one
 *  host listed: a paired computer offline would otherwise look like its channels were deleted. */
function pruneMissingChannels(groups: readonly BotGroup[]): void {
  const hosts = readBotHostIds()
  if (
    groups.length === 0 ||
    hosts.length !== 1 ||
    hosts[0] !== LOCAL_EXECUTION_HOST_ID ||
    !hasListedLocalBotGroups()
  ) {
    return
  }
  const live = new Set(groups.map((group) => group.id))
  editEcholMetaMap((map) => {
    const gone = Object.keys(map).filter((id) => !live.has(id))
    if (gone.length === 0) {
      return null
    }
    return Object.fromEntries(Object.entries(map).filter(([id]) => live.has(id)))
  })
}
