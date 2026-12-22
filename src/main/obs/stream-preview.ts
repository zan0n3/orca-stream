import {
  EMPTY_STREAM_PREVIEW_STATE,
  type StreamPreviewFrame,
  type StreamPreviewState
} from '../../shared/stream-preview'
import type { ObsSession, ObsSessionOptions } from './obs-websocket-session'
import { payloadString } from '../../shared/stream-payload-fields'

// Why 5 fps at 640px: keeps OBS GPU screenshot readbacks and IPC overhead low while live encoding.
const FRAME_MS = 200
const STATS_MS = 1000
const RECONNECT_MS = 5000
const FRAME_WIDTH = 640

type StreamPreviewOptions = {
  openSession: (options: ObsSessionOptions) => Promise<ObsSession>
  onState: (state: StreamPreviewState) => void
  onFrame: (frame: StreamPreviewFrame) => void
  now?: () => number
}

const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

/** Polls OBS for program screenshots and output health while the stream desk's Stream tab is open. */
export class StreamPreview {
  private state: StreamPreviewState = EMPTY_STREAM_PREVIEW_STATE
  private session: ObsSession | null = null
  private connecting: Promise<ObsSession> | null = null
  private watchers = 0
  private activeCommands = 0
  private frameTimer: NodeJS.Timeout | null = null
  private statsTimer: NodeJS.Timeout | null = null
  private reconnectTimer: NodeJS.Timeout | null = null
  private lastBytes: { bytes: number; at: number } | null = null
  private readonly now: () => number

  constructor(private readonly options: StreamPreviewOptions) {
    this.now = options.now ?? Date.now
  }

  getState(): StreamPreviewState {
    return this.state
  }

  async watch(): Promise<StreamPreviewState> {
    this.watchers++
    await this.connect().catch(() => {})
    return this.state
  }

  unwatch(): void {
    this.watchers = Math.max(0, this.watchers - 1)
    if (this.watchers === 0) {
      this.disconnect()
    }
  }

  async setScene(sceneName: string): Promise<StreamPreviewState> {
    this.activeCommands++
    try {
      const session = await this.connect()
      await session.request('SetCurrentProgramScene', { sceneName })
      await this.pollStats()
    } finally {
      this.activeCommands--
      if (this.watchers === 0 && this.activeCommands === 0) {
        this.disconnect()
      }
    }
    return this.state
  }

  private connect(): Promise<ObsSession> {
    if (this.session) {
      return Promise.resolve(this.session)
    }
    this.connecting ??= this.options
      .openSession({ onClose: () => this.handleClose() })
      .then(async (session) => {
        if (this.watchers === 0 && this.activeCommands === 0) {
          session.close()
          return session
        }
        this.session = session
        this.lastBytes = null
        await this.pollStats()
        if (this.session === session && this.watchers > 0) {
          this.scheduleFrame(session, 0)
          this.scheduleStats(session)
        }
        return session
      })
      .catch((error: unknown) => {
        this.setState({
          ...EMPTY_STREAM_PREVIEW_STATE,
          error: error instanceof Error ? error.message : String(error)
        })
        this.scheduleReconnect()
        throw error
      })
      .finally(() => {
        this.connecting = null
        if (this.watchers === 0 && this.activeCommands === 0 && this.session) {
          this.disconnect()
        }
      })
    return this.connecting
  }

  private disconnect(): void {
    this.clearTimers()
    const session = this.session
    this.session = null
    session?.close()
  }

  private handleClose(): void {
    this.session = null
    this.clearTimers()
    this.setState({ ...EMPTY_STREAM_PREVIEW_STATE, error: 'The connection to OBS closed.' })
    this.scheduleReconnect()
  }

  private clearTimers(): void {
    for (const timer of [this.frameTimer, this.statsTimer, this.reconnectTimer]) {
      if (timer) {
        clearTimeout(timer)
      }
    }
    this.frameTimer = null
    this.statsTimer = null
    this.reconnectTimer = null
  }

  // Why: OBS often starts after the desk opens (Go live launches it).
  private scheduleReconnect(): void {
    if (this.watchers === 0 || this.reconnectTimer) {
      return
    }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (this.watchers > 0 && !this.session) {
        void this.connect().catch(() => {})
      }
    }, RECONNECT_MS)
  }

  // Why chained timeouts: a slow screenshot must delay the next one, never stack requests on OBS.
  private scheduleFrame(session: ObsSession, delay: number): void {
    this.frameTimer = setTimeout(() => {
      if (this.session !== session || this.watchers === 0) {
        return
      }
      const startedAt = this.now()
      void this.captureFrame(session).finally(() => {
        if (this.session === session && this.watchers > 0) {
          // Why from the start: pace to a steady frame rate instead of adding the capture time to every gap.
          this.scheduleFrame(session, Math.max(0, FRAME_MS - (this.now() - startedAt)))
        }
      })
    }, delay)
  }

  private scheduleStats(session: ObsSession): void {
    this.statsTimer = setTimeout(() => {
      if (this.session !== session || this.watchers === 0) {
        return
      }
      void this.pollStats()
        .catch(() => {})
        .finally(() => {
          if (this.session === session && this.watchers > 0) {
            this.scheduleStats(session)
          }
        })
    }, STATS_MS)
  }

  private async captureFrame(session: ObsSession): Promise<void> {
    const scene = this.state.scene
    if (this.session !== session || !scene) {
      return
    }
    try {
      const shot = await session.request('GetSourceScreenshot', {
        sourceName: scene,
        imageFormat: 'jpg',
        imageWidth: FRAME_WIDTH,
        imageCompressionQuality: 60
      })
      if (typeof shot.imageData === 'string') {
        this.options.onFrame({ dataUrl: shot.imageData, capturedAt: this.now() })
      }
    } catch {
      // A scene switch mid-request rejects once; the next tick uses the new scene.
    }
  }

  private async pollStats(): Promise<void> {
    const session = this.session
    if (!session) {
      return
    }
    const [scene, list, stream, record, stats] = await Promise.all([
      session.request('GetCurrentProgramScene'),
      session.request('GetSceneList'),
      session.request('GetStreamStatus'),
      session.request('GetRecordStatus'),
      session.request('GetStats')
    ])
    const scenes = (Array.isArray(list.scenes) ? list.scenes : [])
      .map((entry: unknown) => payloadString(entry, 'sceneName'))
      .filter((name): name is string => name !== null)
      // Why reverse: OBS lists scenes bottom-up; the UI shows them in the dock's top-down order.
      .toReversed()
    const streaming = stream.outputActive === true
    const bytes = num(stream.outputBytes)
    const at = this.now()
    let kbps: number | null = null
    if (streaming && bytes !== null) {
      const last = this.lastBytes
      if (last && bytes >= last.bytes && at > last.at) {
        kbps = Math.round(((bytes - last.bytes) * 8) / (at - last.at))
      }
      this.lastBytes = { bytes, at }
    } else {
      this.lastBytes = null
    }
    const cpu = num(stats.cpuUsage)
    this.setState({
      connected: true,
      error: null,
      scene:
        typeof scene.currentProgramSceneName === 'string' ? scene.currentProgramSceneName : null,
      scenes,
      streaming,
      reconnecting: stream.outputReconnecting === true,
      recording: record.outputActive === true,
      timecode:
        streaming && typeof stream.outputTimecode === 'string' ? stream.outputTimecode : null,
      kbps: kbps ?? (streaming ? this.state.kbps : null),
      congestion: streaming ? num(stream.outputCongestion) : null,
      droppedFrames: num(stream.outputSkippedFrames) ?? 0,
      totalFrames: num(stream.outputTotalFrames) ?? 0,
      fps: num(stats.activeFps),
      cpuPercent: cpu === null ? null : Math.round(cpu * 10) / 10,
      renderSkippedFrames: num(stats.renderSkippedFrames) ?? 0,
      encoderSkippedFrames: num(stats.outputSkippedFrames) ?? 0
    })
  }

  private setState(state: StreamPreviewState): void {
    this.state = state
    this.options.onState(state)
  }
}
