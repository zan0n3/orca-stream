import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, net } from 'electron'
import WebSocket from 'ws'
import type { Store } from '../persistence/loading-store/store'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type {
  TwitchChatAuthState,
  TwitchChatSendResult,
  TwitchChatSnapshot,
  TwitchStreamStats
} from '../../shared/twitch-chat-types'
import { normalizeTwitchChannel } from '../../shared/twitch-chat-channel'
import { TwitchChatClient, type TwitchChatSocketFactory } from '../twitch/twitch-chat-client'
import { TwitchChatSender } from '../twitch/twitch-chat-sender'
import { TwitchChatModerator } from '../twitch/twitch-chat-moderator'
import { fetchTwitchStreamStats } from '../twitch/twitch-stream-stats'
import type { TwitchFetch } from '../twitch/twitch-api'
import {
  twitchModActionSchema,
  type TwitchModResult,
  type TwitchModState
} from '../../shared/twitch-chat-moderation'
import { twitchAuthFileStore } from '../twitch/twitch-auth-store'
import { TwitchChatHistoryStore } from '../twitch/twitch-chat-history-store'

// Why: busy channels post many lines per second; coalesce into one full snapshot per window.
const BROADCAST_THROTTLE_MS = 100
// Why: Twitch's viewer count itself only updates every minute or so; poll slower while offline.
const STATS_POLL_MS = 30_000
const STATS_OFFLINE_POLL_MS = 120_000
const STATS_MAX_BACKOFF_MS = 5 * 60_000

const twitchFetch: TwitchFetch = (url, init) => net.fetch(url, init)
let client: TwitchChatClient | null = null
let history: TwitchChatHistoryStore | null = null
let sender: TwitchChatSender | null = null
let unsubscribeSettings: (() => void) | null = null
let broadcastTimer: ReturnType<typeof setTimeout> | null = null
const snapshotListeners = new Set<(snapshot: TwitchChatSnapshot) => void>()
let stats: TwitchStreamStats | null = null
let statsTimer: ReturnType<typeof setTimeout> | null = null
let statsDelayMs = STATS_POLL_MS
let statsGeneration = 0
let statsDemanded = false
const statsListeners = new Set<(stats: TwitchStreamStats | null) => void>()

export function getTwitchStreamStats(): TwitchStreamStats | null {
  return stats
}

/** Enables or pauses Helix stats polling so offline/idle sessions do not poll Twitch every 30s. */
export function setTwitchStatsDemand(demanded: boolean): void {
  if (statsDemanded === demanded) {
    return
  }
  statsDemanded = demanded
  if (demanded) {
    void refreshStats()
  } else {
    statsGeneration += 1
    if (statsTimer) {
      clearTimeout(statsTimer)
      statsTimer = null
    }
  }
}

/** Viewer/follower/chatter numbers for the stream chat dashboard; null while signed out. */
export function subscribeTwitchStreamStats(
  listener: (stats: TwitchStreamStats | null) => void
): () => void {
  statsListeners.add(listener)
  return () => {
    statsListeners.delete(listener)
  }
}

function setStats(next: TwitchStreamStats | null): void {
  stats = next
  for (const listener of statsListeners) {
    listener(next)
  }
}

function scheduleStats(delayMs: number): void {
  statsTimer = setTimeout(() => {
    statsTimer = null
    void refreshStats()
  }, delayMs)
  statsTimer.unref?.()
}

// Twitch has no push for these numbers. Polling stops while signed out or without a channel
// (sign-in and channel changes call this again) and backs off while Twitch keeps failing.
async function refreshStats(): Promise<void> {
  if (statsTimer) {
    clearTimeout(statsTimer)
    statsTimer = null
  }
  if (!statsDemanded) {
    return
  }
  const generation = ++statsGeneration
  try {
    const next = sender ? await fetchTwitchStreamStats(twitchFetch, sender) : null
    if (generation === statsGeneration && statsDemanded) {
      setStats(next)
      statsDelayMs = next?.live ? STATS_POLL_MS : STATS_OFFLINE_POLL_MS
      if (next) {
        scheduleStats(statsDelayMs)
      }
    }
  } catch (error) {
    // Why keep the last numbers: one failed poll should not blank the dashboard mid-stream.
    console.warn(
      '[twitch-chat] could not refresh stream stats:',
      error instanceof Error ? error.message : error
    )
    if (generation === statsGeneration && statsDemanded) {
      statsDelayMs = Math.min(statsDelayMs * 2, STATS_MAX_BACKOFF_MS)
      scheduleStats(statsDelayMs)
    }
  }
}

export function getTwitchChatSnapshot(): TwitchChatSnapshot | null {
  return client?.getSnapshot() ?? null
}

/** Throttled like the renderer broadcast; used by the stream overlay server. */
export function subscribeTwitchChatSnapshots(
  listener: (snapshot: TwitchChatSnapshot) => void
): () => void {
  snapshotListeners.add(listener)
  return () => {
    snapshotListeners.delete(listener)
  }
}

export function getTwitchChatChannelFromSettings(
  settings: Pick<GlobalSettings, 'experimentalTwitchChat' | 'twitchChatChannel'>
): string | null {
  return settings.experimentalTwitchChat === true
    ? normalizeTwitchChannel(settings.twitchChatChannel)
    : null
}

const createWsSocket: TwitchChatSocketFactory = (url, handlers) => {
  const socket = new WebSocket(url, {
    perMessageDeflate: false,
    handshakeTimeout: 15_000,
    maxPayload: 1024 * 1024
  })
  socket.on('open', handlers.onOpen)
  socket.on('message', (raw, isBinary) => {
    if (!isBinary) {
      handlers.onMessage(raw.toString())
    }
  })
  // Why: ws always follows 'error' with 'close', which owns reconnects; an unhandled 'error' would crash main.
  socket.on('error', () => {})
  socket.once('close', handlers.onClose)
  return {
    send: (data) => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(data)
      }
    },
    close: () => socket.terminate()
  }
}

// Why all windows: the stream chat window shows its own composer and needs auth changes too.
function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send(channel, payload)
    }
  }
}

function broadcastSnapshot(snapshot: TwitchChatSnapshot): void {
  broadcast('twitchChat:changed', snapshot)
}

function scheduleBroadcast(): void {
  if (broadcastTimer) {
    return
  }
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null
    if (client) {
      const snapshot = client.getSnapshot()
      history?.save(snapshot)
      broadcastSnapshot(snapshot)
      for (const listener of snapshotListeners) {
        listener(snapshot)
      }
    }
  }, BROADCAST_THROTTLE_MS)
  broadcastTimer.unref?.()
}

export function registerTwitchChatHandlers(store: Store): void {
  disposeTwitchChat()
  const chat = new TwitchChatClient({ createSocket: createWsSocket, onChange: scheduleBroadcast })
  client = chat
  const initialChannel = getTwitchChatChannelFromSettings(store.getSettings())
  chat.setChannel(initialChannel)
  history = new TwitchChatHistoryStore(join(app.getPath('userData'), 'twitch-chat-history.json'))
  if (initialChannel) {
    // Why after connect: restoreMessages skips itself once live chat has already arrived.
    void history.load(initialChannel).then((saved) => chat.restoreMessages(initialChannel, saved))
  }
  unsubscribeSettings = store.onSettingsChanged((updates, settings) => {
    if ('experimentalTwitchChat' in updates || 'twitchChatChannel' in updates) {
      chat.setChannel(getTwitchChatChannelFromSettings(settings))
      setStats(null)
      void refreshStats()
    }
  })

  const chatSender = new TwitchChatSender({
    fetch: twitchFetch,
    store: twitchAuthFileStore,
    getClientId: () => store.getSettings().twitchChatClientId?.trim() || null,
    getChannel: () => getTwitchChatChannelFromSettings(store.getSettings()),
    onChange: (state) => {
      broadcast('twitchChat:authChanged', state)
      if (state.state !== 'pending') {
        void refreshStats()
      }
    }
  })
  sender = chatSender
  const moderator = new TwitchChatModerator(twitchFetch, chatSender)
  void refreshStats()

  ipcMain.removeHandler('twitchChat:getSnapshot')
  ipcMain.removeHandler('twitchChat:getAuthState')
  ipcMain.removeHandler('twitchChat:startSignIn')
  ipcMain.removeHandler('twitchChat:cancelSignIn')
  ipcMain.removeHandler('twitchChat:signOut')
  ipcMain.removeHandler('twitchChat:send')
  ipcMain.removeHandler('twitchChat:getModState')
  ipcMain.removeHandler('twitchChat:moderate')
  ipcMain.handle('twitchChat:getSnapshot', (): TwitchChatSnapshot => chat.getSnapshot())
  // Why wait: answering before the saved sign-in loads would flash "signed out" in the UI.
  ipcMain.handle('twitchChat:getAuthState', async (): Promise<TwitchChatAuthState> => {
    await chatSender.whenLoaded()
    return chatSender.getAuthState()
  })
  ipcMain.handle('twitchChat:startSignIn', (): Promise<TwitchChatAuthState> =>
    chatSender.startSignIn()
  )
  ipcMain.handle('twitchChat:cancelSignIn', (): TwitchChatAuthState => chatSender.cancelSignIn())
  ipcMain.handle('twitchChat:signOut', (): TwitchChatAuthState => chatSender.signOut())
  ipcMain.handle('twitchChat:send', (_event, text: unknown): Promise<TwitchChatSendResult> =>
    typeof text === 'string'
      ? chatSender.send(text)
      : Promise.resolve({ ok: false, error: 'Type a message first.' })
  )
  ipcMain.handle('twitchChat:getModState', (): Promise<TwitchModState> => moderator.getState())
  ipcMain.handle('twitchChat:moderate', (_event, raw: unknown): Promise<TwitchModResult> => {
    const action = twitchModActionSchema.safeParse(raw)
    return action.success
      ? moderator.run(action.data)
      : Promise.resolve({ ok: false, error: 'Orca did not understand that mod action.' })
  })
}

export function disposeTwitchChat(): void {
  unsubscribeSettings?.()
  unsubscribeSettings = null
  if (broadcastTimer) {
    clearTimeout(broadcastTimer)
    broadcastTimer = null
  }
  void history?.flush()
  history = null
  client?.dispose()
  client = null
  sender?.cancelSignIn()
  sender = null
  if (statsTimer) {
    clearTimeout(statsTimer)
    statsTimer = null
  }
  statsDelayMs = STATS_POLL_MS
  statsGeneration += 1
  statsDemanded = false
  stats = null
}
