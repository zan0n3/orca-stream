import { randomBytes } from 'node:crypto'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { writePluginFileAtomically } from '../plugins/installation/plugin-atomic-file-write'
import type { Store } from '../persistence/loading-store/store'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { TwitchChatSnapshot } from '../../shared/twitch-chat-types'
import {
  buildStreamOverlayUrl,
  normalizeStreamOverlayPort,
  type StreamDeskDashboard,
  type StreamOverlayPage,
  type StreamOverlayStatus
} from '../../shared/stream-overlay'
import { agentHookServer } from '../agent-hooks/server/agent-hook-server'
import {
  nextStreamOverlayAgentExpiry,
  projectStreamOverlayAgents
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

// Why files: a hotkey or the stream launcher script can call these without the token in its own config.
function controlUrlFiles(): { privacy: string; live: string } {
  const userData = app.getPath('userData')
  return {
    privacy: path.join(userData, 'stream-privacy-url'),
    live: path.join(userData, 'stream-live-url')
  }
}

async function writeControlUrlFiles(
  status: StreamOverlayStatus,
  token: string | undefined
): Promise<void> {
  const files = controlUrlFiles()
  if (status.state === 'listening' && token) {
    const base = `http://127.0.0.1:${status.port}`
    const query = `token=${encodeURIComponent(token)}`
    // Why 0600: the URLs carry the overlay token.
    await writePluginFileAtomically(
      files.privacy,
      `${base}${STREAM_PRIVACY_PATH}?${query}&action=toggle\n`,
      { mode: 0o600 }
    )
    await writePluginFileAtomically(
      files.live,
      `${base}${STREAM_MODE_PATH}?${query}&action=start\n`,
      { mode: 0o600 }
    )
  } else {
    await rm(files.privacy, { force: true })
    await rm(files.live, { force: true })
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

function getDashboard(): StreamDeskDashboard {
  return { stats: getTwitchStreamStats(), agents: getAgentsPayload().agents }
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
  overlay.setToken(settings.streamOverlayToken)
  writePrivacyUrlFile(overlay.getStatus(), settings.streamOverlayToken)
  void overlay.start(normalizeStreamOverlayPort(settings.streamOverlayPort))
}

export function registerStreamOverlayHandlers(store: Store): void {
  disposeStreamOverlay()
  const overlay = new StreamOverlayServer({
    getChat: () => toCombinedChatPayload(getTwitchChatSnapshot()),
    getAgents: getAgentsPayload,
    getStats: () => ({ stats: getTwitchStreamStats() }),
    onPrivacy: setStreamPrivacy,
    onStreamMode: setStreamMode,
    onStatusChange: (status) => {
      broadcast('streamOverlay:statusChanged', status)
      writePrivacyUrlFile(status, store.getSettings().streamOverlayToken)
    }
  })

  // Why: "done" rows age out by time, not by a hook event, so republish when the next one expires.
  let expiryTimer: ReturnType<typeof setTimeout> | null = null
  // Why both: OBS browser sources read the overlay server; the stream desk window reads IPC.
  const publishAgents = (): void => {
    overlay.publishAgents(getAgentsPayload())
    broadcast('streamOverlay:dashboardChanged', getDashboard())
    if (expiryTimer) {
      clearTimeout(expiryTimer)
      expiryTimer = null
    }
    const now = Date.now()
    const expiry = nextStreamOverlayAgentExpiry(agentHookServer.getStatusSnapshot(), now)
    if (expiry !== null) {
      expiryTimer = setTimeout(publishAgents, expiry - now)
      expiryTimer.unref?.()
    }
  }
  let agentTimer: ReturnType<typeof setTimeout> | null = null
  const publishAgentsSoon = (): void => {
    if (agentTimer) {
      return
    }
    agentTimer = setTimeout(() => {
      agentTimer = null
      publishAgents()
    }, AGENT_PUBLISH_THROTTLE_MS)
    agentTimer.unref?.()
  }
  publishAgents()

  const unsubscribeChat = subscribeTwitchChatSnapshots((snapshot) =>
    overlay.publishChat(toCombinedChatPayload(snapshot))
  )
  const unsubscribeYouTube = subscribeYouTubeChatMessages(() =>
    overlay.publishChat(toCombinedChatPayload(getTwitchChatSnapshot()))
  )
  const unsubscribeStats = subscribeTwitchStreamStats((stats) => {
    overlay.publishStats({ stats })
    broadcast('streamOverlay:dashboardChanged', getDashboard())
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
  ipcMain.handle('streamOverlay:getDashboard', (): StreamDeskDashboard => getDashboard())

  teardown = () => {
    unsubscribeChat()
    unsubscribeYouTube()
    unsubscribeStats()
    unsubscribeAgents()
    unsubscribeSettings()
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
