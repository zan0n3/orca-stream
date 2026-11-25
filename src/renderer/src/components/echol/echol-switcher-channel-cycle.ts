/** The channel `step` away from `current` in list order, wrapping; the first or last when none is open. */
export function adjacentEcholChannelId(
  channelIds: readonly string[],
  current: string | null,
  step: 1 | -1
): string | null {
  if (channelIds.length === 0) {
    return null
  }
  const at = current === null ? -1 : channelIds.indexOf(current)
  if (at === -1) {
    return (step === 1 ? channelIds[0] : channelIds.at(-1)) ?? null
  }
  return channelIds[(at + step + channelIds.length) % channelIds.length] ?? null
}

/** The next unread, unmuted channel after `current` in list order, wrapping; never `current` itself. */
export function nextUnreadEcholChannelId(
  channels: readonly { id: string; unread: boolean; muted: boolean }[],
  current: string | null
): string | null {
  const at = current === null ? -1 : channels.findIndex((channel) => channel.id === current)
  for (let offset = 1; offset <= channels.length; offset += 1) {
    const channel = channels[(at + offset + channels.length) % channels.length]
    if (channel && channel.id !== current && channel.unread && !channel.muted) {
      return channel.id
    }
  }
  return null
}
