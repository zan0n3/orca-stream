import { WebContentsView, session, type BrowserWindow, type Rectangle } from 'electron'
import {
  buildYouTubeChannelLiveUrl,
  buildYouTubePopoutChatUrl,
  isYouTubePopoutChatUrl,
  parseYouTubeChannelLivePage,
  reconcileYouTubeChatMessages,
  sanitizeYouTubeChatScrape,
  type YouTubeChatMessage,
  type YouTubeChatState,
  type YouTubeLiveLookup
} from '../../shared/youtube-live-chat'
import {
  YOUTUBE_CHAT_READER_SCRIPT,
  YOUTUBE_CHAT_READER_WORLD_ID
} from './youtube-chat-page-reader'
import { nextYouTubeChatTarget } from './youtube-chat-target'

const LOOKUP_TIMEOUT_MS = 15_000
const RECHECK_OFFLINE_MS = 30_000
const RECHECK_LIVE_MS = 60_000
const READ_INTERVAL_MS = 1_000
// Why: a quiet chat backs off to this; the first new message snaps back to READ_INTERVAL_MS.
const READ_IDLE_MAX_MS = 5_000
const KEPT_MESSAGES = 200

type YouTubeChatControllerOptions = {
  window: BrowserWindow
  /** Session partition of Orca's default browser profile, where the streamer is signed in. */
  partition: string
  getChannelId: () => string
  getManualVideoId: () => string | null
  onState: (state: YouTubeChatState) => void
  onMessages: (messages: readonly YouTubeChatMessage[]) => void
}

async function lookUpLiveVideo(partition: string, channelId: string): Promise<YouTubeLiveLookup> {
  const response = await session
    .fromPartition(partition)
    .fetch(buildYouTubeChannelLiveUrl(channelId), {
      credentials: 'include',
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS)
    })
  if (new URL(response.url).hostname.startsWith('consent.')) {
    throw new Error("YouTube asks for cookie consent; open youtube.com once in Orca's browser.")
  }
  if (!response.ok) {
    throw new Error(`YouTube answered ${response.status}.`)
  }
  return parseYouTubeChannelLivePage(await response.text())
}

/** Finds the channel's broadcast and shows its signed-in popout chat inside the stream chat window. */
export class YouTubeChatController {
  private state: YouTubeChatState
  private messages: YouTubeChatMessage[] = []
  private view: WebContentsView | null = null
  private loadedVideoId: string | null = null
  private bounds: Rectangle | null = null
  private recheckTimer: ReturnType<typeof setTimeout> | null = null
  private readTimer: ReturnType<typeof setTimeout> | null = null
  private readDelayMs = READ_INTERVAL_MS
  private reading = false
  private lookupGeneration = 0
  private offlineStreak = 0
  private disposed = false

  constructor(private readonly options: YouTubeChatControllerOptions) {
    this.state = {
      status: 'checking',
      videoId: null,
      source: 'auto',
      channelId: options.getChannelId(),
      checkedAt: null,
      error: null,
      page: null
    }
  }

  getState(): YouTubeChatState {
    return this.state
  }

  getMessages(): readonly YouTubeChatMessage[] {
    return this.messages
  }

  start(): void {
    void this.refresh()
  }

  /** Bounds of the page's YouTube panel in window coordinates; null hides the embedded chat. */
  setBounds(bounds: Rectangle | null): void {
    this.bounds = bounds
    this.applyBounds()
  }

  async refresh(): Promise<void> {
    if (this.disposed) {
      return
    }
    if (this.recheckTimer) {
      clearTimeout(this.recheckTimer)
      this.recheckTimer = null
    }
    const generation = ++this.lookupGeneration
    const channelId = this.options.getChannelId()
    const manual = this.options.getManualVideoId()
    let lookup: YouTubeLiveLookup | Error
    if (manual) {
      lookup = { state: 'live', videoId: manual }
    } else {
      if (!this.state.videoId) {
        this.setState({ ...this.state, status: 'checking', channelId, source: 'auto' })
      }
      try {
        lookup = await lookUpLiveVideo(this.options.partition, channelId)
      } catch (error) {
        lookup = error instanceof Error ? error : new Error(String(error))
      }
    }
    if (this.disposed || generation !== this.lookupGeneration) {
      return
    }
    // Why: leaving or entering a manual override must not keep the other source's video.
    const sameSource = this.state.source === (manual ? 'manual' : 'auto')
    const target = nextYouTubeChatTarget(
      sameSource ? this.state : { status: 'checking', videoId: null },
      sameSource ? this.offlineStreak : 0,
      lookup
    )
    this.offlineStreak = target.offlineStreak
    this.setState({
      ...this.state,
      ...target.state,
      channelId,
      source: manual ? 'manual' : 'auto',
      checkedAt: Date.now(),
      page: target.state.videoId === this.loadedVideoId ? this.state.page : null
    })
    this.showVideo(target.state.videoId)
    if (!manual) {
      this.recheckTimer = setTimeout(
        () => void this.refresh(),
        target.state.videoId ? RECHECK_LIVE_MS : RECHECK_OFFLINE_MS
      )
      this.recheckTimer.unref?.()
    }
  }

  dispose(): void {
    this.disposed = true
    if (this.recheckTimer) {
      clearTimeout(this.recheckTimer)
    }
    this.showVideo(null)
  }

  private showVideo(videoId: string | null): void {
    if (videoId === this.loadedVideoId) {
      return
    }
    this.loadedVideoId = videoId
    this.setMessages([])
    if (!videoId) {
      this.destroyView()
      return
    }
    const view = this.view ?? this.createView()
    void view.webContents.loadURL(buildYouTubePopoutChatUrl(videoId)).catch(() => {
      // Why ignore: a failed load shows as chatPresent=false on the next read.
    })
    this.applyBounds()
  }

  private createView(): WebContentsView {
    const view = new WebContentsView({
      webPreferences: {
        partition: this.options.partition,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        // Why: chat must keep arriving for the overlay while the Chat tab hides this view.
        backgroundThrottling: false
      }
    })
    const contents = view.webContents
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', (event) => {
      if (!isYouTubePopoutChatUrl(event.url)) {
        event.preventDefault()
      }
    })
    contents.on('will-redirect', (event) => {
      if (!isYouTubePopoutChatUrl(event.url)) {
        event.preventDefault()
      }
    })
    contents.setAudioMuted(true)
    this.options.window.contentView.addChildView(view)
    this.view = view
    this.readDelayMs = READ_INTERVAL_MS
    this.scheduleRead(view)
    return view
  }

  private destroyView(): void {
    if (this.readTimer) {
      clearTimeout(this.readTimer)
      this.readTimer = null
    }
    const view = this.view
    this.view = null
    if (!view) {
      return
    }
    if (!this.options.window.isDestroyed()) {
      this.options.window.contentView.removeChildView(view)
    }
    if (!view.webContents.isDestroyed()) {
      view.webContents.close()
    }
  }

  private applyBounds(): void {
    const view = this.view
    if (!view) {
      return
    }
    const bounds = this.bounds
    if (!bounds || bounds.width < 1 || bounds.height < 1) {
      view.setVisible(false)
      return
    }
    // Why the zoom factor: the page measures CSS pixels; views are placed in window DIPs.
    const zoom = this.options.window.webContents.getZoomFactor()
    view.setBounds({
      x: Math.round(bounds.x * zoom),
      y: Math.round(bounds.y * zoom),
      width: Math.round(bounds.width * zoom),
      height: Math.round(bounds.height * zoom)
    })
    view.setVisible(true)
  }

  private scheduleRead(view: WebContentsView): void {
    this.readTimer = setTimeout(() => {
      this.readTimer = null
      void this.readPage().then((changed) => {
        if (this.view !== view || this.disposed) {
          return
        }
        this.readDelayMs = changed
          ? READ_INTERVAL_MS
          : Math.min(this.readDelayMs * 2, READ_IDLE_MAX_MS)
        this.scheduleRead(view)
      })
    }, this.readDelayMs)
    this.readTimer.unref?.()
  }

  /** True when the chat or page state changed. */
  private async readPage(): Promise<boolean> {
    const view = this.view
    if (this.reading || !view || view.webContents.isDestroyed() || view.webContents.isLoading()) {
      return false
    }
    this.reading = true
    let changed = false
    const videoId = this.loadedVideoId
    try {
      const raw: unknown = await view.webContents.executeJavaScriptInIsolatedWorld(
        YOUTUBE_CHAT_READER_WORLD_ID,
        [{ code: YOUTUBE_CHAT_READER_SCRIPT }]
      )
      // Why: a view swapped or a video changed mid-read makes this scrape stale.
      if (this.view === view && videoId === this.loadedVideoId) {
        changed = this.applyScrape(raw)
      }
    } catch {
      // Why ignore: the page may be mid-navigation; the next tick reads again.
    }
    this.reading = false
    return changed
  }

  private applyScrape(raw: unknown): boolean {
    let changed = false
    const scrape = sanitizeYouTubeChatScrape(raw)
    const page = this.state.page
    if (
      !page ||
      page.chatPresent !== scrape.page.chatPresent ||
      page.canSend !== scrape.page.canSend ||
      page.notice !== scrape.page.notice
    ) {
      this.setState({ ...this.state, page: scrape.page })
      changed = true
    }
    const next = reconcileYouTubeChatMessages(
      this.messages,
      scrape.messages,
      Date.now(),
      KEPT_MESSAGES
    )
    if (next.changed) {
      this.setMessages(next.messages)
      changed = true
    }
    return changed
  }

  private setMessages(messages: YouTubeChatMessage[]): void {
    if (messages.length === 0 && this.messages.length === 0) {
      return
    }
    this.messages = messages
    this.options.onMessages(messages)
  }

  private setState(state: YouTubeChatState): void {
    this.state = state
    this.options.onState(state)
  }
}
