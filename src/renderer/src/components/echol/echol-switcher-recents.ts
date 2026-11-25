// The quick switcher's recent picks: a per-viewer convenience, so storage failures read as none.
const STORAGE_KEY = 'orca.echol.switcher.recents'
const MAX_RECENTS = 12

export function echolSwitcherChannelKey(channelId: string): string {
  return `channel:${channelId}`
}

export function readEcholSwitcherRecents(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter((key): key is string => typeof key === 'string').slice(0, MAX_RECENTS)
      : []
  } catch {
    return []
  }
}

export function rememberEcholSwitcherPick(key: string): void {
  const next = [key, ...readEcholSwitcherRecents().filter((entry) => entry !== key)].slice(
    0,
    MAX_RECENTS
  )
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Private windows and full storage just forget the pick.
  }
}
