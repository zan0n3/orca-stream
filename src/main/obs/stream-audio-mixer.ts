import { analyzeSetup, checkResult } from '../../shared/stream-audio-checks'
import {
  STREAM_AUDIO_CHECK_SECONDS,
  type StreamAudioChannel,
  type StreamAudioCheckId,
  type StreamAudioCheckResult,
  type StreamAudioLevel,
  type StreamAudioState
} from '../../shared/stream-audio'
import type { ObsSession, ObsSessionOptions } from './obs-websocket-session'
import {
  decodeInputVolumeMeters,
  fetchObsAudioChannels,
  gradeRecordedAudioCheck,
  pickAudioRoles
} from './stream-audio-inputs'
import { SUNO_OBS_INPUT } from './suno-stream-player'
import { payloadString } from '../../shared/stream-payload-fields'

// obs-websocket EventSubscription bits.
const EVENTS_INPUTS = 1 << 3
const EVENTS_INPUT_VOLUME_METERS = 1 << 16
const LEVEL_PUSH_MS = 100
const RECONNECT_MS = 5000

type StreamAudioMixerOptions = {
  openSession: (options: ObsSessionOptions) => Promise<ObsSession>
  onState: (state: StreamAudioState) => void
  onLevels: (levels: Record<string, StreamAudioLevel>) => void
  sleep?: (ms: number) => Promise<void>
}

/** The Audio tab's link to OBS: mixer state, live meters, fader/mute control and sound checks. */
export class StreamAudioMixer {
  private state: StreamAudioState = { connected: false, channels: [], error: null }
  private session: ObsSession | null = null
  private connecting: Promise<ObsSession> | null = null
  private watchers = 0
  private activeCommands = 0
  private latest: Record<string, StreamAudioLevel> = {}
  private pendingRawMeters: unknown[] | null = null
  private refreshing: Promise<void> | null = null
  private recorders = new Set<(levels: Record<string, StreamAudioLevel>) => void>()
  private levelTimer: NodeJS.Timeout | null = null
  private reconnectTimer: NodeJS.Timeout | null = null
  private readonly sleep: (ms: number) => Promise<void>

  constructor(private readonly options: StreamAudioMixerOptions) {
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  }

  getState(): StreamAudioState {
    return this.state
  }

  async watch(): Promise<StreamAudioState> {
    this.watchers++
    await this.connect().catch(() => {})
    return this.state
  }

  unwatch(): void {
    this.watchers = Math.max(0, this.watchers - 1)
    if (this.shouldDisconnect()) {
      this.disconnect()
    }
  }

  async setVolume(inputName: string, volumeDb: number): Promise<StreamAudioState> {
    return this.withCommand(async (session) => {
      await session.request('SetInputVolume', { inputName, inputVolumeDb: volumeDb })
      this.patchChannel(inputName, { volumeDb })
      return this.state
    })
  }

  async setMuted(inputName: string, muted: boolean): Promise<StreamAudioState> {
    return this.withCommand(async (session) => {
      await session.request('SetInputMute', { inputName, inputMuted: muted })
      this.patchChannel(inputName, { muted })
      return this.state
    })
  }

  async runCheck(id: StreamAudioCheckId): Promise<StreamAudioCheckResult> {
    return this.withCommand(async () => {
      await this.refresh()
      const roles = pickAudioRoles(this.state.channels)
      const channel = (name: string | null): StreamAudioChannel | undefined =>
        this.state.channels.find((entry) => entry.name === name)
      if (id === 'setup') {
        return checkResult(id, analyzeSetup(this.state.channels, roles))
      }
      const mic = channel(roles.mic)
      const music = channel(roles.music)
      const suno = channel(roles.suno)
      if ((id === 'mic' || id === 'balance') && !mic) {
        return checkResult(id, [{ status: 'fail', message: 'No microphone input found in OBS.' }])
      }
      if ((id === 'music' && !music) || (id === 'balance' && !music && !suno)) {
        return checkResult(id, [
          { status: 'fail', message: 'No music input (Spotify) found in OBS.' }
        ])
      }
      if (id === 'suno' && !suno) {
        return checkResult(id, [
          {
            status: 'warn',
            message: `No ${SUNO_OBS_INPUT} in OBS yet. Send a song to stream from the Suno tab once, then run this while it plays.`
          }
        ])
      }
      const samples = await this.record(STREAM_AUDIO_CHECK_SECONDS[id] * 1000)
      return gradeRecordedAudioCheck(id, { mic, music, suno }, samples)
    })
  }

  private async withCommand<T>(run: (session: ObsSession) => Promise<T>): Promise<T> {
    this.activeCommands++
    try {
      return await run(await this.connect())
    } finally {
      this.activeCommands--
      if (this.shouldDisconnect()) {
        this.disconnect()
      }
    }
  }

  private shouldDisconnect(): boolean {
    return this.watchers === 0 && this.recorders.size === 0 && this.activeCommands === 0
  }

  private patchChannel(
    inputName: string,
    patch: Partial<Pick<StreamAudioChannel, 'volumeDb' | 'muted'>>
  ): void {
    let changed = false
    const channels = this.state.channels.map((channel) => {
      if (channel.name !== inputName) {
        return channel
      }
      changed = true
      return { ...channel, ...patch }
    })
    if (changed) {
      this.setState({ ...this.state, channels })
    }
  }

  private async record(durationMs: number): Promise<Record<string, StreamAudioLevel[]>> {
    const samples: Record<string, StreamAudioLevel[]> = {}
    const recorder = (levels: Record<string, StreamAudioLevel>): void => {
      for (const [name, level] of Object.entries(levels)) {
        ;(samples[name] ??= []).push(level)
      }
    }
    this.recorders.add(recorder)
    try {
      await this.sleep(durationMs)
    } finally {
      this.recorders.delete(recorder)
      if (this.watchers === 0) {
        this.disconnect()
      }
    }
    return samples
  }

  private connect(): Promise<ObsSession> {
    if (this.session) {
      return Promise.resolve(this.session)
    }
    this.connecting ??= this.options
      .openSession({
        eventSubscriptions: EVENTS_INPUTS | EVENTS_INPUT_VOLUME_METERS,
        onEvent: (type, data) => this.handleEvent(type, data),
        onClose: () => this.handleClose()
      })
      .then(async (session) => {
        if (this.shouldDisconnect()) {
          session.close()
          return session
        }
        this.session = session
        await this.refresh()
        return session
      })
      .catch((error: unknown) => {
        this.setState({
          connected: false,
          channels: [],
          error: error instanceof Error ? error.message : String(error)
        })
        this.scheduleReconnect()
        throw error
      })
      .finally(() => {
        this.connecting = null
        if (this.shouldDisconnect() && this.session) {
          this.disconnect()
        }
      })
    return this.connecting
  }

  private disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.stopLevelPush()
    const session = this.session
    this.session = null
    session?.close()
  }

  private handleClose(): void {
    this.session = null
    this.stopLevelPush()
    this.latest = {}
    this.options.onLevels(this.latest)
    this.setState({ connected: false, channels: [], error: 'The connection to OBS closed.' })
    this.scheduleReconnect()
  }

  // Why: OBS is often started after the Audio tab is opened (Go live launches it).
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

  private async refresh(): Promise<void> {
    if (this.refreshing) {
      return this.refreshing
    }
    const session = this.session
    if (!session) {
      return
    }
    const run = fetchObsAudioChannels(session).then((channels) => {
      if (this.session === session) {
        this.setState({ connected: true, channels, error: null })
      }
    })
    this.refreshing = run.finally(() => {
      if (this.refreshing === run) {
        this.refreshing = null
      }
    })
    return this.refreshing
  }

  private handleEvent(type: string, data: Record<string, unknown>): void {
    if (type === 'InputVolumeMeters') {
      const inputs = Array.isArray(data.inputs) ? data.inputs : []
      if (this.recorders.size > 0) {
        const levels = decodeInputVolumeMeters(inputs)
        this.latest = levels
        this.pendingRawMeters = null
        this.scheduleLevelPush()
        for (const recorder of this.recorders) {
          recorder(levels)
        }
      } else {
        // Why defer math: OBS pushes 20 Hz meters, but the UI only displays 10 Hz.
        this.pendingRawMeters = inputs
        this.scheduleLevelPush()
      }
      return
    }
    if (type === 'InputVolumeChanged' || type === 'InputMuteStateChanged') {
      const name = payloadString(data, 'inputName')
      if (!name) {
        return
      }
      this.patchChannel(
        name,
        type === 'InputVolumeChanged'
          ? { volumeDb: Number(data.inputVolumeDb) }
          : { muted: data.inputMuted === true }
      )
      return
    }
    if (/^Input(Created|Removed|NameChanged)$/.test(type)) {
      void this.refresh().catch(() => {})
    }
  }

  // Why throttle on OBS's meter events: about 20/s arrive; the Audio tab needs at most 10/s.
  private scheduleLevelPush(): void {
    if (this.levelTimer) {
      return
    }
    this.levelTimer = setTimeout(() => {
      this.levelTimer = null
      if (this.pendingRawMeters) {
        this.latest = decodeInputVolumeMeters(this.pendingRawMeters)
        this.pendingRawMeters = null
      }
      this.options.onLevels(this.latest)
    }, LEVEL_PUSH_MS)
  }

  private stopLevelPush(): void {
    if (this.levelTimer) {
      clearTimeout(this.levelTimer)
      this.levelTimer = null
    }
    this.pendingRawMeters = null
  }

  private setState(state: StreamAudioState): void {
    this.state = state
    this.options.onState(state)
  }
}
