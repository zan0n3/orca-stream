// Echol's per-channel settings with an optimistic overlay: settings writes replace the whole map
// and land only after main acknowledges, so quick edits must build on the last one, not the store.
import { useSyncExternalStore } from 'react'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { EcholChannelMeta } from '../../../../shared/echol/echol-types'

export type EcholMetaMap = Readonly<Record<string, EcholChannelMeta>>

const EMPTY: EcholMetaMap = {}
let pending: EcholMetaMap | null = null
let writes: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

function notify(): void {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const readPending = (): EcholMetaMap | null => pending

export function readEcholMetaMap(): EcholMetaMap {
  return pending ?? useAppStore.getState().settings?.echolChannels ?? EMPTY
}

export function useEcholMetaMap(): EcholMetaMap {
  const saved = useAppStoreKey('settings', (settings) => settings?.echolChannels)
  const overlay = useSyncExternalStore(subscribe, readPending, readPending)
  return overlay ?? saved ?? EMPTY
}

/** Applies `edit` to the newest map; returning the same map (or null) writes nothing. */
export function editEcholMetaMap(edit: (map: EcholMetaMap) => EcholMetaMap | null): void {
  const base = readEcholMetaMap()
  const next = edit(base)
  if (!next || next === base) {
    return
  }
  pending = next
  notify()
  writes = writes.then(() => persist(next))
}

async function persist(map: EcholMetaMap): Promise<void> {
  // A newer edit is queued behind this one and carries it.
  if (pending !== map) {
    return
  }
  try {
    await useAppStore.getState().updateSettingsOrThrow({ echolChannels: { ...map } })
  } catch (error) {
    console.error('Failed to save Echol channel settings:', error)
  } finally {
    if (pending === map) {
      pending = null
      notify()
    }
  }
}
