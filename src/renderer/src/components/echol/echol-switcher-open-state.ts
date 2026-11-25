// Whether the quick switcher is open; module state so the command palette and the shortcut can open it
// without reaching into the layer that renders it.
import { useSyncExternalStore } from 'react'

/** Marks the switcher's own DOM, where its chord closes it instead of yielding to the text field. */
export const ECHOL_QUICK_SWITCHER_ATTRIBUTE = 'data-echol-quick-switcher'

let open = false
const listeners = new Set<() => void>()

export function setEcholQuickSwitcherOpen(next: boolean): void {
  if (open === next) {
    return
  }
  open = next
  for (const listener of listeners) {
    listener()
  }
}

export function openEcholQuickSwitcher(): void {
  setEcholQuickSwitcherOpen(true)
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function readOpen(): boolean {
  return open
}

export function useEcholQuickSwitcherOpen(): boolean {
  return useSyncExternalStore(subscribe, readOpen, readOpen)
}
