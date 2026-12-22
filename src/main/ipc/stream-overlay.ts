import { randomBytes } from 'node:crypto'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, ipcMain, type WebContents } from 'electron'
import { writePluginFileAtomically } from '../plugins/installation/plugin-atomic-file-write'
import type { Store } from '../persistence/loading-store/store'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { TwitchChatSnapshot } from '../../shared/twitch-chat-types'
import {
  buildStreamOverlayUrl,
  normalizeStreamOverlayPort,
  type StreamDeskDashboard,
  type StreamOverlayAgent,
  type StreamOverlayPage,
  type StreamOverlayStatus
} from '../../shared/stream-overlay'
import { agentHookServer } from '../agent-hooks/server/agent-hook-server'
import {
  nextStreamOverlayAgentExpiry,
  projectStreamOverlayAgents,
  sameProjectedStreamOverlayAgents
} from '../stream-overlay/stream-overlay-agents'
import { setStreamPrivacy } from './stream-privacy'
import { setStreamMode } from './stream-mode'
import {
  STREAM_MODE_PATH,
  STREAM_PRIVACY_PATH,
  StreamOverlayServer,
  type StreamOverlayChatPayload
} from '../stream-overlay/stream-overlay-server'
import {
  getTwitchChatSnapshot,
  getTwitchStreamStats,
  setTwitchStatsDemand,
  subscribeTwitchChatSnapshots,
  subscribeTwitchStreamStats
} from './twitch-chat'
import { getYouTubeChatMessages, subscribeYouTubeChatMessages } from './youtube-chat'
import { mergeYouTubeIntoChatPayload } from '../stream-overlay/stream-overlay-youtube-merge'

const OVERLAY_CHAT_MESSAGE_LIMIT = 50
const AGENT_PUBLISH_THROTTLE_MS = 250

let teardown: (() => void) | null = null
let readyUrls: ((page: StreamOverlayPage, query?: string) => string | null) | null = null

/** Overlay URL with the live token, or null until the server is listening. */
export function getStreamOverlayUrl(page: StreamOverlayPage, query = ''): string | null {
  return readyUrls?.(page, query) ?? null
}

export function generateStreamOverlayToken(): string {
  return randomBytes(18).toString('base64url')
}

function toChatPayload(snapshot: TwitchChatSnapshot | null): StreamOverlayChatPayload {
  return {
    channel: snapshot?.channel ?? null,
    status: snapshot?.status ?? 'disabled',
    messages: (snapshot?.messages ?? []).slice(-OVERLAY_CHAT_MESSAGE_LIMIT).map((message) => ({
      id: message.id,
      name: message.displayName,
      text: message.text,
      isAction: message.isAction,
      color: message.color
    }))
  }
}

function toCombinedChatPayload(snapshot: TwitchChatSnapshot | null): StreamOverlayChatPayload {
  return mergeYouTubeIntoChatPayload(
    toChatPayload(snapshot),
    snapshot?.messages ?? [],
    getYouTubeChatMessages(),
    OVERLAY_CHAT_MESSAGE_LIMIT
  )
}

function getAgentsPayload(): { agents: ReturnType<typeof projectStreamOverlayAgents> } {
  return { agents: projectStreamOverlayAgents(agentHookServer.getStatusSnapshot(), Date.now()) }
}

async function writeControlUrlFiles(
  status: StreamOverlayStatus,
  token: string | undefined
): Promise<void> {
  // Why files: a hotkey or the stream launcher script can call these without the token in its own config.
  const userData = app.getPath('userData')
  const privacy = path.join(userData, 'stream-privacy-url')
  const live = path.join(userData, 'stream-live-url')
  if (status.state === 'listening' && token) {
    const base = `http://127.0.0.1:${status.port}`
    const query = `token=${encodeURIComponent(token)}`
    // Why 0600: the URLs carry the overlay token.
    await writePluginFileAtomically(
      privacy,
      `${base}${STREAM_PRIVACY_PATH}?${query}&action=toggle\n`,
      {
        mode: 0o600
      }
    )
    await writePluginFileAtomically(live, `${base}${STREAM_MODE_PATH}?${query}&action=start\n`, {
      mode: 0o600
    })
  } else {
    await rm(privacy, { force: true })
    await rm(live, { force: true })
  }
}

// Why chained: status can flip faster than a write lands; the files must end at the latest status.
let controlUrlWrite: Promise<void> = Promise.resolve()
function writePrivacyUrlFile(status: StreamOverlayStatus, token: string | undefined): void {
  controlUrlWrite = controlUrlWrite
    .then(() => writeControlUrlFiles(status, token))
    .catch((error: unknown) => {
      console.warn('[stream-overlay] could not write the stream control URL files', error)
    })
}

function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send(channel, payload)
    }
  }
}

function applySettings(store: Store, overlay: StreamOverlayServer, settings: GlobalSettings): void {
  if (settings.experimentalStreamOverlay !== true) {
    void overlay.stop()
    return
  }
  if (!settings.streamOverlayToken) {
    // Why: the settings listener re-enters with the stored token and starts the server then.
    store.updateSettings(
      { streamOverlayToken: generateStreamOverlayToken() },
      { notifyListeners: true }
    )
    return
  }
  const port = normalizeStreamOverlayPort(settings.streamOverlayPort)
  const current = overlay.getStatus()
  overlay.setToken(settings.streamOverlayToken)
  if (current.state === 'listening' && current.port === port) {
    writePrivacyUrlFile(current, settings.streamOverlayToken)
  }
  void overlay.start(port)
}

export function registerStreamOverlayHandlers(store: Store): void {
  disposeStreamOverlay()
  // Why per watcher: only windows that opened Stream Desk need dashboard IPC updates.
  const dashboardWatchers = new Map<number, { contents: WebContents; onDestroyed: () => void }>()
  let lastAgents: StreamOverlayAgent[] | null = null

  const sendDashboard = (dashboard: StreamDeskDashboard): void => {
    for (const [id, entry] of dashboardWatchers) {
      if (entry.contents.isDestroyed()) {
        dashboardWatchers.delete(id)
        continue
      }
      entry.contents.send('streamOverlay:dashboardChanged', dashboard)
    }
  }

  let overlayRef: StreamOverlayServer | null = null
  const syncStatsDemand = (): void => {
    setTwitchStatsDemand(Boolean(overlayRef?.hasClients('stats')) || dashboardWatchers.size > 0)
  }

  const overlay = new StreamOverlayServer({
    getChat: () => toCombinedChatPayload(getTwitchChatSnapshot()),
    getAgents: getAgentsPayload,
    getStats: () => ({ stats: getTwitchStreamStats() }),
    onPrivacy: setStreamPrivacy,
    onStreamMode: setStreamMode,
    onStatusChange: (status) => {
      broadcast('streamOverlay:statusChanged', status)
      writePrivacyUrlFile(status, store.getSettings().streamOverlayToken)
    },
    onClientsChange: () => {
      syncStatsDemand()
      if (overlay.hasClients('agents')) {
        publishAgents()
      }
    }
  })
  overlayRef = overlay

  // Why: "done" rows age out by time, not by a hook event, so republish when the next one expires.
  let expiryTimer: ReturnType<typeof setTimeout> | null = null
  // Why demand-gated: skip snapshotting, hashing, and IPC when no OBS source or Stream Desk is watching.
  const scheduleExpiry = (
    snapshot: ReturnType<typeof agentHookServer.getStatusSnapshot>,
    now: number
  ): void => {
    const expiry = nextStreamOverlayAgentExpiry(snapshot, now)
    if (expiry !== null && !expiryTimer) {
      expiryTimer = setTimeout(publishAgents, expiry - now)
      expiryTimer.unref?.()
    }
  }
  const publishAgents = (): void => {
    if (expiryTimer) {
      clearTimeout(expiryTimer)
      expiryTimer = null
    }
    const wantOverlay = overlay.hasClients('agents')
    const wantDashboard = dashboardWatchers.size > 0
    if (!wantOverlay && !wantDashboard) {
      lastAgents = null
      return
    }
    const now = Date.now()
    const snapshot = agentHookServer.getStatusSnapshot()
    const agents = projectStreamOverlayAgents(snapshot, now)
    if (!sameProjectedStreamOverlayAgents(lastAgents, agents)) {
      lastAgents = agents
      if (wantOverlay) {
        overlay.publishAgents({ agents })
      }
      if (wantDashboard) {
        sendDashboard({ stats: getTwitchStreamStats(), agents })
      }
    }
    scheduleExpiry(snapshot, now)
  }
  let agentTimer: ReturnType<typeof setTimeout> | null = null
  const publishAgentsSoon = (): void => {
    if (agentTimer || (!overlay.hasClients('agents') && dashboardWatchers.size === 0)) {
      return
    }
    agentTimer = setTimeout(() => {
      agentTimer = null
      publishAgents()
    }, AGENT_PUBLISH_THROTTLE_MS)
    agentTimer.unref?.()
  }

  const unsubscribeChat = subscribeTwitchChatSnapshots((snapshot) => {
    if (overlay.hasClients('chat')) {
      overlay.publishChat(toCombinedChatPayload(snapshot))
    }
  })
  const unsubscribeYouTube = subscribeYouTubeChatMessages(() => {
    if (overlay.hasClients('chat')) {
      overlay.publishChat(toCombinedChatPayload(getTwitchChatSnapshot()))
    }
  })
  const unsubscribeStats = subscribeTwitchStreamStats((stats) => {
    overlay.publishStats({ stats })
    if (dashboardWatchers.size > 0) {
      sendDashboard({ stats, agents: lastAgents ?? getAgentsPayload().agents })
    }
  })
  const unsubscribeAgents = agentHookServer.subscribeStatusChanges(publishAgentsSoon)
  const unsubscribeSettings = store.onSettingsChanged((updates, settings) => {
    if (
      'experimentalStreamOverlay' in updates ||
      'streamOverlayPort' in updates ||
      'streamOverlayToken' in updates
    ) {
      applySettings(store, overlay, settings)
    }
  })
  applySettings(store, overlay, store.getSettings())

  readyUrls = (page, query = '') => {
    const status = overlay.getStatus()
    const token = store.getSettings().streamOverlayToken
    return status.state === 'listening' && token
      ? `${buildStreamOverlayUrl(status.port, token, page)}${query}`
      : null
  }

  ipcMain.removeHandler('streamOverlay:getStatus')
  ipcMain.removeHandler('streamOverlay:getDashboard')
  ipcMain.handle('streamOverlay:getStatus', (): StreamOverlayStatus => overlay.getStatus())
  ipcMain.handle('streamOverlay:getDashboard', (event): StreamDeskDashboard => {
    const contents = event.sender
    if (!dashboardWatchers.has(contents.id)) {
      const onDestroyed = (): void => {
        if (dashboardWatchers.delete(contents.id)) {
          syncStatsDemand()
        }
      }
      dashboardWatchers.set(contents.id, { contents, onDestroyed })
      contents.once('destroyed', onDestroyed)
      syncStatsDemand()
    }
    const now = Date.now()
    const snapshot = agentHookServer.getStatusSnapshot()
    const agents = projectStreamOverlayAgents(snapshot, now)
    lastAgents = agents
    scheduleExpiry(snapshot, now)
    return { stats: getTwitchStreamStats(), agents }
  })

  teardown = () => {
    unsubscribeChat()
    unsubscribeYouTube()
    unsubscribeStats()
    unsubscribeAgents()
    unsubscribeSettings()
    for (const entry of dashboardWatchers.values()) {
      if (!entry.contents.isDestroyed()) {
        entry.contents.removeListener('destroyed', entry.onDestroyed)
      }
    }
    dashboardWatchers.clear()
    setTwitchStatsDemand(false)
    if (expiryTimer) {
      clearTimeout(expiryTimer)
    }
    if (agentTimer) {
      clearTimeout(agentTimer)
    }
    void overlay.stop()
  }
}

export function disposeStreamOverlay(): void {
  teardown?.()
  teardown = null
  readyUrls = null
}
