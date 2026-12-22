import { ipcMain, type BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import type { Store } from '../persistence/loading-store/store'
import { loadBrowserHub } from '../browser/hub/browser-hub-loader'
import {
  DEFAULT_YOUTUBE_CHAT_CHANNEL_ID,
  parseYouTubeVideoId,
  type YouTubeChatMessage,
  type YouTubeChatState
} from '../../shared/youtube-live-chat'
import { YouTubeChatController } from '../youtube-chat/youtube-chat-controller'

let store: Store | null = null
let controller: YouTubeChatController | null = null
let chatWindow: BrowserWindow | null = null
const messageListeners = new Set<(messages: readonly YouTubeChatMessage[]) => void>()

export function getYouTubeChatMessages(): readonly YouTubeChatMessage[] {
  return controller?.getMessages() ?? []
}

/** YouTube messages read from the stream desk's popout, for the overlay feed. */
export function subscribeYouTubeChatMessages(
  listener: (messages: readonly YouTubeChatMessage[]) => void
): () => void {
  messageListeners.add(listener)
  return () => {
    messageListeners.delete(listener)
  }
}

function sendToChatWindow(channel: string, payload: unknown): void {
  const window = chatWindow
  if (window && !window.isDestroyed() && !window.webContents.isDestroyed()) {
    window.webContents.send(channel, payload)
  }
}

function notifyMessages(messages: readonly YouTubeChatMessage[]): void {
  sendToChatWindow('youtubeChat:messagesChanged', messages)
  for (const listener of messageListeners) {
    listener(messages)
  }
}

function sendState(state: YouTubeChatState): void {
  sendToChatWindow('youtubeChat:stateChanged', state)
}

// Why: only the stream desk window may drive the embedded YouTube view; the app preload exposes it everywhere.
function fromChatWindow(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return Boolean(chatWindow && !chatWindow.isDestroyed() && event.sender === chatWindow.webContents)
}

function readBounds(value: unknown): Electron.Rectangle | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const record: Record<string, unknown> = { ...value }
  const numbers = [record.x, record.y, record.width, record.height]
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 20_000)) {
    return null
  }
  const [x, y, width, height] = numbers.map(Number)
  return { x, y, width, height }
}

/** Embeds YouTube chat in the stream desk window for as long as that window lives. */
export function attachYouTubeChat(window: BrowserWindow): void {
  const settingsStore = store
  if (!settingsStore) {
    return
  }
  detachYouTubeChat()
  chatWindow = window
  // Why loaded on demand: the browser hub stays out of the startup chunk.
  void loadBrowserHub().then(({ browserSessionRegistry }) => {
    if (chatWindow !== window || window.isDestroyed()) {
      return
    }
    const next = new YouTubeChatController({
      window,
      partition: browserSessionRegistry.getDefaultProfile().partition,
      getChannelId: () => DEFAULT_YOUTUBE_CHAT_CHANNEL_ID,
      getManualVideoId: () => parseYouTubeVideoId(settingsStore.getSettings().youtubeChatVideoId),
      onState: sendState,
      onMessages: notifyMessages
    })
    controller = next
    window.once('closed', () => {
      if (controller === next) {
        detachYouTubeChat()
      }
    })
    next.start()
  }, console.error)
}

export function detachYouTubeChat(): void {
  const current = controller
  controller = null
  chatWindow = null
  if (current) {
    current.dispose()
    notifyMessages([])
  }
}

export function registerYouTubeChatHandlers(settingsStore: Store): void {
  store = settingsStore
  ipcMain.removeHandler('youtubeChat:getState')
  ipcMain.removeHandler('youtubeChat:getMessages')
  ipcMain.removeHandler('youtubeChat:setVideo')
  ipcMain.removeHandler('youtubeChat:recheck')
  ipcMain.removeAllListeners('youtubeChat:setBounds')
  ipcMain.handle('youtubeChat:getState', (event): YouTubeChatState | null =>
    fromChatWindow(event) ? (controller?.getState() ?? null) : null
  )
  ipcMain.handle('youtubeChat:getMessages', (event): readonly YouTubeChatMessage[] =>
    fromChatWindow(event) ? getYouTubeChatMessages() : []
  )
  ipcMain.on('youtubeChat:setBounds', (event, bounds: unknown) => {
    if (fromChatWindow(event)) {
      controller?.setBounds(readBounds(bounds))
    }
  })
  ipcMain.handle(
    'youtubeChat:setVideo',
    async (event, input: unknown): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!fromChatWindow(event)) {
        return { ok: false, error: 'Not allowed.' }
      }
      const text = typeof input === 'string' ? input.trim() : ''
      const videoId = text ? parseYouTubeVideoId(text) : ''
      if (videoId === null) {
        return { ok: false, error: 'That is not a YouTube video id or link.' }
      }
      settingsStore.updateSettings({ youtubeChatVideoId: videoId }, { notifyListeners: true })
      await controller?.refresh()
      return { ok: true }
    }
  )
  ipcMain.handle('youtubeChat:recheck', async (event): Promise<void> => {
    if (fromChatWindow(event)) {
      await controller?.refresh()
    }
  })
}
