import type { Input, WebContents } from 'electron'

const ZOOM_STEP = 0.5
const MIN_ZOOM_LEVEL = -3
const MAX_ZOOM_LEVEL = 5

/** Alt + -/+ (or the numpad keys) step the zoom, Alt + 0 resets it; null for any other key. */
export function nextStreamDeskZoomLevel(input: Input, current: number): number | null {
  if (input.type !== 'keyDown' || !input.alt || input.control || input.meta) {
    return null
  }
  // Why `code`: on macOS Option rewrites `key` (Option+- is "–"), but the physical key stays put.
  switch (input.code) {
    case 'Minus':
    case 'NumpadSubtract':
      return Math.max(MIN_ZOOM_LEVEL, current - ZOOM_STEP)
    case 'Equal':
    case 'NumpadAdd':
      return Math.min(MAX_ZOOM_LEVEL, current + ZOOM_STEP)
    case 'Digit0':
    case 'Numpad0':
      return 0
    default:
      return null
  }
}

export function installStreamDeskZoomKeys(webContents: WebContents): void {
  webContents.on('before-input-event', (event, input) => {
    const next = nextStreamDeskZoomLevel(input, webContents.getZoomLevel())
    if (next !== null) {
      event.preventDefault()
      webContents.setZoomLevel(next)
    }
  })
}
