import { useSyncExternalStore } from 'react'
import type { StreamAudioLevel } from '../../../../shared/stream-audio'

// Why outside React state: levels arrive 10x a second, and only the meters should re-render.
let levels: Record<string, StreamAudioLevel> = {}
const listeners = new Set<() => void>()

function sameLevel(a: StreamAudioLevel | undefined, b: StreamAudioLevel | undefined): boolean {
  return a?.peakDb === b?.peakDb && a?.rmsDb === b?.rmsDb
}

/** Keeps the previous entry when a channel's numbers are unchanged, so its meter skips the render. */
export function setStreamAudioLevels(next: Record<string, StreamAudioLevel>): void {
  const merged: Record<string, StreamAudioLevel> = {}
  for (const [name, level] of Object.entries(next)) {
    merged[name] = sameLevel(levels[name], level) ? levels[name] : level
  }
  levels = merged
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useStreamAudioLevel(inputName: string): StreamAudioLevel | undefined {
  return useSyncExternalStore(subscribe, () => levels[inputName])
}
