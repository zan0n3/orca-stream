// Per-viewer conveniences for a channel's header: its last tab and the thread pane's width.
// Storage failures (private windows, full storage) read as nothing remembered.
import { useCallback, useState } from 'react'

export type EcholChannelTab = 'messages' | 'canvas' | 'pins'

const TABS_KEY = 'orca.echol.header.tabs'
const FLYOUT_WIDTH_KEY = 'orca.echol.header.threadWidth'
const TABS_MAX = 200
export const ECHOL_FLYOUT_MIN_WIDTH = 300
export const ECHOL_FLYOUT_MAX_WIDTH = 720
const ECHOL_FLYOUT_DEFAULT_WIDTH = 400

function isTab(value: unknown): value is EcholChannelTab {
  return value === 'messages' || value === 'canvas' || value === 'pins'
}

function readTabs(): [string, EcholChannelTab][] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(TABS_KEY) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter(
          (entry): entry is [string, EcholChannelTab] =>
            Array.isArray(entry) && typeof entry[0] === 'string' && isTab(entry[1])
        )
      : []
  } catch {
    return []
  }
}

function rememberTab(channelId: string, tab: EcholChannelTab): void {
  // Newest first, so the oldest channels fall off past the cap.
  const next = [[channelId, tab], ...readTabs().filter(([id]) => id !== channelId)].slice(
    0,
    TABS_MAX
  )
  try {
    window.localStorage.setItem(TABS_KEY, JSON.stringify(next))
  } catch {}
}

/** The channel's tab, starting from the one it showed last. */
export function useEcholChannelTab(
  channelId: string
): [EcholChannelTab, (tab: EcholChannelTab) => void] {
  const [tab, setTab] = useState<EcholChannelTab>(
    () => readTabs().find(([id]) => id === channelId)?.[1] ?? 'messages'
  )
  const choose = useCallback(
    (next: EcholChannelTab) => {
      setTab(next)
      rememberTab(channelId, next)
    },
    [channelId]
  )
  return [tab, choose]
}

function readFlyoutWidth(): number {
  try {
    const stored = Number(window.localStorage.getItem(FLYOUT_WIDTH_KEY))
    return Number.isFinite(stored) && stored >= ECHOL_FLYOUT_MIN_WIDTH
      ? Math.min(stored, ECHOL_FLYOUT_MAX_WIDTH)
      : ECHOL_FLYOUT_DEFAULT_WIDTH
  } catch {
    return ECHOL_FLYOUT_DEFAULT_WIDTH
  }
}

/** The thread pane's width, shared by every channel like Slack's. */
export function useEcholFlyoutWidth(): [number, (width: number) => void] {
  const [width, setWidth] = useState(readFlyoutWidth)
  const save = useCallback((next: number) => {
    setWidth(next)
    try {
      window.localStorage.setItem(FLYOUT_WIDTH_KEY, String(Math.round(next)))
    } catch {}
  }, [])
  return [width, save]
}
