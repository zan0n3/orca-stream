import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, ipcMain, screen, shell } from 'electron'
import type { Store } from '../persistence/loading-store/store'
import { STREAM_CHAT_WINDOW_TITLE, type StreamModeState } from '../../shared/stream-overlay'
import { isWindowlessLaunch } from '../window/activation/foreground-activation-policy'
import { installPrivilegedWindowNavigationPolicy } from '../window/security/privileged-window-navigation'
import {
  StreamModeService,
  pickStreamChatDisplay,
  streamChatWindowBounds
} from '../stream-overlay/stream-mode-service'
import { installStreamDeskZoomKeys } from '../stream-overlay/stream-desk-zoom-keys'
import { getStreamOverlayUrl } from './stream-overlay'
import { attachYouTubeChat, detachYouTubeChat, registerYouTubeChatHandlers } from './youtube-chat'

let service: StreamModeService | null = null
let onBrowserWindowCreated: ((event: Electron.Event, created: BrowserWindow) => void) | null = null

export function getStreamHooksDirectory(): string {
  return path.join(app.getPath('userData'), 'stream-hooks')
}

function loadStreamDesk(window: BrowserWindow): void {
  // Why: mirror the dashboard pop-out — the dev server serves the HTML entry, prod loads the emitted file.
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(`${process.env.ELECTRON_RENDERER_URL}/stream-desk.html`)
  } else {
    void window.loadFile(path.join(__dirname, '../renderer/stream-desk.html'))
  }
}

function openChatWindow(): BrowserWindow {
  const display = pickStreamChatDisplay(screen.getAllDisplays(), screen.getPrimaryDisplay().id)
  const window = new BrowserWindow({
    ...(display ? streamChatWindowBounds(display) : { width: 440, height: 900 }),
    title: STREAM_CHAT_WINDOW_TITLE,
    backgroundColor: '#111113',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      // Why the app preload: the desk reuses the sidebar's Suno and Audio panels, which call window.api.
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: true,
      // Why: Chromium shares zoom by origin; a separate session keeps the desk's zoom window-local.
      partition: 'stream-chat',
      webviewTag: false
    }
  })
  installPrivilegedWindowNavigationPolicy(window.webContents)
  installStreamDeskZoomKeys(window.webContents)
  // Why: isolated sessions do not inherit the main session's deny-by-default permission policy.
  window.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) =>
    callback(false)
  )
  window.webContents.session.setPermissionCheckHandler(() => false)
  // Why: compositor window rules (e.g. Hyprland) match this fixed title to place the window.
  window.on('page-title-updated', (event) => event.preventDefault())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.once('ready-to-show', () => {
    // Why showInactive: going live from the main screen must not yank focus to the chat screen.
    if (!isWindowlessLaunch() && !window.isDestroyed()) {
      window.showInactive()
    }
  })
  loadStreamDesk(window)
  attachYouTubeChat(window)
  return window
}

function broadcast(state: StreamModeState): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send('streamMode:changed', state)
    }
  }
}

/** Used by the overlay server's control endpoint (the stream launcher script). */
export function setStreamMode(action: 'start' | 'stop'): Promise<StreamModeState> {
  if (!service) {
    return Promise.reject(new Error('Stream mode is not ready.'))
  }
  return action === 'start' ? service.start() : service.stop()
}

export function registerStreamModeHandlers(store: Store): void {
  disposeStreamMode()
  registerYouTubeChatHandlers(store)
  const hooksDirectory = getStreamHooksDirectory()
  const streamMode = new StreamModeService({
    hooksDirectory,
    enableStreamFeatures: () => {
      void mkdir(hooksDirectory, { recursive: true }).catch(() => {})
      const settings = store.getSettings()
      if (settings.experimentalTwitchChat !== true || settings.experimentalStreamOverlay !== true) {
        store.updateSettings(
          { experimentalTwitchChat: true, experimentalStreamOverlay: true },
          { notifyListeners: true }
        )
      }
    },
    getOverlayUrl: getStreamOverlayUrl,
    openChatWindow,
    onChange: broadcast
  })
  service = streamMode

  ipcMain.removeHandler('streamMode:getState')
  ipcMain.removeHandler('streamMode:start')
  ipcMain.removeHandler('streamMode:stop')
  ipcMain.removeHandler('streamMode:openHooksFolder')
  ipcMain.removeHandler('streamMode:openDesk')
  ipcMain.handle('streamMode:getState', (): StreamModeState => streamMode.getState())
  ipcMain.handle('streamMode:start', (): Promise<StreamModeState> => streamMode.start())
  ipcMain.handle('streamMode:stop', (): Promise<StreamModeState> => streamMode.stop())
  ipcMain.handle('streamMode:openDesk', (): void => streamMode.openDesk())
  ipcMain.handle('streamMode:openHooksFolder', async (): Promise<void> => {
    await mkdir(hooksDirectory, { recursive: true })
    await shell.openPath(hooksDirectory)
  })

  // Why: the chat window alone must not keep a closed Orca alive on Linux/Windows.
  onBrowserWindowCreated = (_event, created) => {
    created.on('closed', () => {
      const remaining = BrowserWindow.getAllWindows().filter(
        (window) => !window.isDestroyed() && window.getTitle() !== STREAM_CHAT_WINDOW_TITLE
      )
      if (remaining.length === 0 && service === streamMode) {
        void streamMode.stop()
      }
    })
  }
  app.on('browser-window-created', onBrowserWindowCreated)
}

export function disposeStreamMode(): void {
  if (onBrowserWindowCreated) {
    app.off('browser-window-created', onBrowserWindowCreated)
    onBrowserWindowCreated = null
  }
  service?.dispose()
  service = null
  detachYouTubeChat()
}
