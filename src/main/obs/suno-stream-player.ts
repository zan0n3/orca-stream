import type { SunoStreamState } from '../../shared/suno-music'
import type { ObsSession } from './obs-websocket-session'
import type { MusicPlayerControl } from './spotify-player-control'
import { SunoMusicBed } from './suno-music-bed'
import { loadSunoInput, SUNO_OBS_INPUT, unloadSunoInput } from './suno-obs-input'

export { SUNO_OBS_INPUT } from './suno-obs-input'

const POLL_MS = 1000
// Why: OBS reports OPENING/NONE until ffmpeg has the file; give up if it never starts.
const START_TIMEOUT_MS = 10_000

type SunoStreamPlayerOptions = {
  openSession: () => Promise<ObsSession>
  onChange: (state: SunoStreamState) => void
  /** When the music app is playing it is paused instead of ducked, so the streamer hears the song alone. */
  musicPlayer?: MusicPlayerControl | null
  sleep?: (ms: number) => Promise<void>
}

type Song = { id: string; filePath: string; fileName: string }

/** halt: the music comes back. handover: another song starts next, so the music stays away. */
type StopMode = 'halt' | 'handover'

type Playback = { stop: StopMode | null; done: Promise<void> }

type PlaybackStatus = Pick<SunoStreamState, 'playing' | 'busy' | 'error'>

/** Plays songs through an OBS media source one after another, keeping the streamer's music away meanwhile. */
export class SunoStreamPlayer {
  private status: PlaybackStatus = { playing: null, busy: false, error: null }
  private queue: Song[] = []
  private playback: Playback | null = null
  private tasks: Promise<void> = Promise.resolve()
  // Why: Stop must cancel an advance to the next song that was scheduled just before it.
  private generation = 0
  private songCount = 0
  private readonly sleep: (ms: number) => Promise<void>
  private readonly music: SunoMusicBed

  constructor(private readonly options: SunoStreamPlayerOptions) {
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
    this.music = new SunoMusicBed({
      openSession: options.openSession,
      musicPlayer: options.musicPlayer,
      sleep: this.sleep
    })
  }

  getState(): SunoStreamState {
    return {
      ...this.status,
      queue: this.queue.map(({ id, fileName }) => ({ id, fileName }))
    }
  }

  /** Plays now, cutting the current song; the queue carries on after it. */
  play(filePath: string, fileName: string): Promise<SunoStreamState> {
    return this.serialize(async () => {
      await this.finishPlayback('handover')
      await this.start({ id: this.nextId(), filePath, fileName })
    })
  }

  /** Adds to the end of the queue, starting it when nothing is playing. */
  enqueue(filePath: string, fileName: string): Promise<SunoStreamState> {
    return this.serialize(async () => {
      this.queue.push({ id: this.nextId(), filePath, fileName })
      if (this.playback) {
        this.publish()
      } else {
        await this.startNext()
      }
    })
  }

  /** Ends the current song and starts the next queued one (or brings the music back). */
  skip(): Promise<SunoStreamState> {
    return this.serialize(async () => {
      await this.finishPlayback('handover')
      await this.startNext()
    })
  }

  /** Stops playing and brings the music back; the queue is kept for later. */
  stop(): Promise<SunoStreamState> {
    this.generation++
    return this.serialize(async () => {
      await this.finishPlayback('halt')
      await this.music.release()
      // Why: clears the busy flag a cancelled advance to the next song left behind.
      this.setStatus({ playing: null, busy: false, error: this.status.error })
    })
  }

  removeFromQueue(id: string): Promise<SunoStreamState> {
    return this.serialize(async () => {
      this.queue = this.queue.filter((song) => song.id !== id)
      this.publish()
    })
  }

  /** Moves a queued song by `offset` places (negative is earlier). */
  moveInQueue(id: string, offset: number): Promise<SunoStreamState> {
    return this.serialize(async () => {
      const index = this.queue.findIndex((song) => song.id === id)
      if (index === -1) {
        return
      }
      const target = Math.max(0, Math.min(this.queue.length - 1, index + offset))
      const [song] = this.queue.splice(index, 1)
      if (song) {
        this.queue.splice(target, 0, song)
      }
      this.publish()
    })
  }

  // Why serialized: Play then Stop pressed quickly must not leave Spotify paused.
  private serialize(task: () => Promise<void>): Promise<SunoStreamState> {
    const run = this.tasks.then(task)
    this.tasks = run.catch(() => {})
    return run.then(() => this.getState())
  }

  private async finishPlayback(mode: StopMode): Promise<void> {
    const playback = this.playback
    if (!playback) {
      return
    }
    playback.stop = mode
    await playback.done
  }

  /** Starts the first queued song, or brings the music back when the queue is empty. */
  private async startNext(): Promise<void> {
    const next = this.queue.shift()
    if (next) {
      await this.start(next)
    } else {
      await this.music.release()
      this.publish()
    }
  }

  private async start(song: Song): Promise<void> {
    this.setStatus({ playing: null, busy: true, error: null })
    let session: ObsSession | null = null
    try {
      session = await this.options.openSession()
      const created = await loadSunoInput(session, song.filePath)
      const music =
        created || !this.music.isHeld() ? await this.music.findMusicInput(session) : null
      // Why only on create: afterwards the fader is the streamer's (set by the Audio tab's Suno check).
      if (created) {
        await session.request('SetInputVolume', {
          inputName: SUNO_OBS_INPUT,
          inputVolumeMul: music?.volumeMul ?? 1
        })
      }
      await this.music.hold(session, music)
      await session.request('TriggerMediaInputAction', {
        inputName: SUNO_OBS_INPUT,
        mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART'
      })
      const playback: Playback = { stop: null, done: Promise.resolve() }
      playback.done = this.watch(session, playback)
      this.playback = playback
      session = null
      this.setStatus({ playing: song.fileName, busy: false, error: null })
    } catch (error) {
      await this.music.release(session ?? undefined).catch(() => {})
      this.setStatus({ playing: null, busy: false, error: errorMessage(error) })
    } finally {
      session?.close()
    }
  }

  private async watch(session: ObsSession, playback: Playback): Promise<void> {
    let error: string | null = null
    try {
      let started = false
      for (let waited = 0; !playback.stop; waited += POLL_MS) {
        await this.sleep(POLL_MS)
        const status = await session.request('GetMediaInputStatus', { inputName: SUNO_OBS_INPUT })
        const mediaState = String(status.mediaState ?? '')
        if (mediaState === 'OBS_MEDIA_STATE_PLAYING') {
          started = true
        } else if (mediaState === 'OBS_MEDIA_STATE_ERROR') {
          throw new Error('OBS could not play this file.')
        } else if (started || /ENDED|STOPPED/.test(mediaState)) {
          break
        } else if (waited >= START_TIMEOUT_MS) {
          throw new Error('OBS never started playing the song.')
        }
      }
      if (playback.stop) {
        await session.request('TriggerMediaInputAction', {
          inputName: SUNO_OBS_INPUT,
          mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_STOP'
        })
      }
    } catch (caught) {
      error = errorMessage(caught)
    }
    await unloadSunoInput(session).catch(() => {})
    // Why only after a clean end: a broken file or OBS failure should not run through the rest of the list.
    const advance = playback.stop === null && error === null && this.queue.length > 0
    if (playback.stop !== 'handover' && !advance) {
      try {
        await this.music.release(session)
      } catch (caught) {
        error ??= `Could not restore the music volume: ${errorMessage(caught)}`
      }
    }
    session.close()
    if (this.playback === playback) {
      this.playback = null
    }
    this.setStatus({ playing: null, busy: advance, error })
    if (advance) {
      const generation = this.generation
      void this.serialize(async () => {
        if (generation === this.generation && !this.playback) {
          await this.startNext()
        }
      })
    }
  }

  private nextId(): string {
    this.songCount++
    return String(this.songCount)
  }

  private publish(): void {
    this.options.onChange(this.getState())
  }

  private setStatus(status: PlaybackStatus): void {
    this.status = status
    this.publish()
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
