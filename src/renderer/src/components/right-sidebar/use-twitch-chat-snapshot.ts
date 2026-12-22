import { useSyncExternalStore } from 'react'
import type {
  TwitchChatConnectionStatus,
  TwitchChatSnapshot
} from '../../../../shared/twitch-chat-types'

const listeners = new Set<() => void>()
let currentSnapshot: TwitchChatSnapshot | null = null
let unsubscribeIpc: (() => void) | null = null

function acceptSnapshot(next: TwitchChatSnapshot | null | undefined): void {
  if (!next || (currentSnapshot && currentSnapshot.revision >= next.revision)) {
    return
  }
  currentSnapshot = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    unsubscribeIpc = window.api.twitchChat.onChanged(acceptSnapshot)
    void window.api.twitchChat.getSnapshot().then(acceptSnapshot, () => {})
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      unsubscribeIpc?.()
      unsubscribeIpc = null
    }
  }
}

function getSnapshot(): TwitchChatSnapshot | null {
  return currentSnapshot
}

function getStatus(): TwitchChatConnectionStatus {
  return currentSnapshot?.status ?? 'connecting'
}

export function useTwitchChatSnapshot(): TwitchChatSnapshot | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** Subscribes only to connection status so headers do not re-render on every incoming chat message. */
export function useTwitchChatStatus(): TwitchChatConnectionStatus {
  return useSyncExternalStore(subscribe, getStatus, getStatus)
}
