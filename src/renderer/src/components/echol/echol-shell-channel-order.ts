import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'

function lastActivityAt(channel: EcholChannelSummary): number {
  return channel.latest?.at ?? channel.group.createdAt
}

/** Starred channels first, then the most recently active; name breaks ties so the order is stable. */
export function orderEcholChannels(
  channels: readonly EcholChannelSummary[]
): EcholChannelSummary[] {
  return channels.toSorted(
    (a, b) =>
      Number(b.starred) - Number(a.starred) ||
      lastActivityAt(b) - lastActivityAt(a) ||
      a.name.localeCompare(b.name)
  )
}
