// The Echol sidebar's width and folded sections: per-viewer conveniences, so storage failures read as defaults.
import { useCallback, useState } from 'react'
import { clampSidebarResizeWidth } from '@/hooks/useSidebarResize'

export const ECHOL_SIDEBAR_MIN_WIDTH = 200
export const ECHOL_SIDEBAR_MAX_WIDTH = 360
export const ECHOL_SIDEBAR_DEFAULT_WIDTH = 260

const WIDTH_KEY = 'orca.echol.sidebar.width'
const FOLDED_KEY = 'orca.echol.sidebar.folded'

export type EcholSidebarSectionId = 'channels' | 'directMessages'

function readItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Private windows and full storage just forget the choice.
  }
}

export function readEcholSidebarWidth(): number {
  const stored = Number(readItem(WIDTH_KEY))
  return Number.isFinite(stored) && stored > 0
    ? clampSidebarResizeWidth(stored, ECHOL_SIDEBAR_MIN_WIDTH, ECHOL_SIDEBAR_MAX_WIDTH)
    : ECHOL_SIDEBAR_DEFAULT_WIDTH
}

export function useEcholSidebarWidth(): [number, (width: number) => void] {
  const [width, setWidthState] = useState(readEcholSidebarWidth)
  const setWidth = useCallback((next: number) => {
    const clamped = clampSidebarResizeWidth(next, ECHOL_SIDEBAR_MIN_WIDTH, ECHOL_SIDEBAR_MAX_WIDTH)
    setWidthState(clamped)
    writeItem(WIDTH_KEY, String(Math.round(clamped)))
  }, [])
  return [width, setWidth]
}

function readFolded(): ReadonlySet<EcholSidebarSectionId> {
  try {
    const parsed: unknown = JSON.parse(readItem(FOLDED_KEY) ?? '[]')
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter(
            (id): id is EcholSidebarSectionId => id === 'channels' || id === 'directMessages'
          )
        : []
    )
  } catch {
    return new Set()
  }
}

export function useEcholSidebarFoldedSections(): {
  folded: ReadonlySet<EcholSidebarSectionId>
  toggle: (id: EcholSidebarSectionId) => void
} {
  const [folded, setFolded] = useState(readFolded)
  const toggle = useCallback(
    (id: EcholSidebarSectionId) => {
      const next = new Set(folded)
      if (!next.delete(id)) {
        next.add(id)
      }
      setFolded(next)
      writeItem(FOLDED_KEY, JSON.stringify([...next]))
    },
    [folded]
  )
  return { folded, toggle }
}
