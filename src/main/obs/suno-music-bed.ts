import type { ObsSession } from './obs-websocket-session'
import { obsList, obsStringField, SUNO_OBS_INPUT } from './suno-obs-input'
import type { MusicPlayerControl } from './spotify-player-control'

// Why ~-18 dB, not mute: a bed of music under the song sounds like a DJ handover, not a cut.
const DUCKED_FACTOR = 0.12
const FADE_STEPS = 12
const FADE_MS = 1500
const RESUME_FADE_MS = 3000

export type MusicInput = { name: string; volumeMul: number }

type Held = { ducked: MusicInput | null; pausedPlayer: boolean }

/**
 * The streamer's own music while Suno songs play: paused (or ducked if the app ignores the pause)
 * on the first song, and only given back when the last queued song is done.
 */
export class SunoMusicBed {
  private held: Held | null = null

  constructor(
    private readonly options: {
      openSession: () => Promise<ObsSession>
      musicPlayer?: MusicPlayerControl | null
      sleep: (ms: number) => Promise<void>
    }
  ) {}

  isHeld(): boolean {
    return this.held !== null
  }

  async hold(session: ObsSession, music: MusicInput | null): Promise<void> {
    if (this.held) {
      return
    }
    const held: Held = { ducked: null, pausedPlayer: false }
    // Why set first: a failure halfway must still give back whatever was taken.
    this.held = held
    // Why fall back: a song must still play if the music app ignores the pause.
    held.pausedPlayer = await this.pausePlayer().catch(() => false)
    if (music && !held.pausedPlayer) {
      held.ducked = music
      await this.fade(session, music.name, music.volumeMul, music.volumeMul * DUCKED_FACTOR)
    }
  }

  async release(existing?: ObsSession): Promise<void> {
    const held = this.held
    if (!held) {
      return
    }
    this.held = null
    const session = existing ?? (held.ducked ? await this.options.openSession() : null)
    try {
      if (held.ducked && session) {
        const { name, volumeMul } = held.ducked
        await this.fade(session, name, volumeMul * DUCKED_FACTOR, volumeMul)
      }
      if (held.pausedPlayer) {
        await this.resumePlayer()
      }
    } finally {
      if (!existing) {
        session?.close()
      }
    }
  }

  /** The unmuted Spotify/music input and its fader level, or null. */
  async findMusicInput(session: ObsSession): Promise<MusicInput | null> {
    const names = obsList(await session.request('GetInputList'), 'inputs')
      .map((input) => obsStringField(input, 'inputName'))
      .filter((name): name is string => name !== null && name !== SUNO_OBS_INPUT)
    const name = names.find((n) => /spotify/i.test(n)) ?? names.find((n) => /music/i.test(n))
    if (!name) {
      return null
    }
    const { inputMuted } = await session.request('GetInputMute', { inputName: name })
    if (inputMuted === true) {
      return null
    }
    const { inputVolumeMul } = await session.request('GetInputVolume', { inputName: name })
    const volumeMul = Number(inputVolumeMul)
    return Number.isFinite(volumeMul) && volumeMul > 0 ? { name, volumeMul } : null
  }

  /** Fades the music app out and pauses it; its volume is put back while paused. */
  private async pausePlayer(): Promise<boolean> {
    const player = this.options.musicPlayer
    if (!player || !(await player.isPlaying())) {
      return false
    }
    const volume = await player.getVolume()
    try {
      await this.rampPlayer(player, volume, 0, FADE_MS)
      await player.pause()
    } finally {
      await player.setVolume(volume)
    }
    return true
  }

  private async resumePlayer(): Promise<void> {
    const player = this.options.musicPlayer
    // Why check: the streamer may have pressed play themselves during the song.
    if (!player || (await player.isPlaying())) {
      return
    }
    const volume = await player.getVolume()
    try {
      await player.setVolume(0)
      await player.play()
      await this.rampPlayer(player, 0, volume, RESUME_FADE_MS)
    } finally {
      // Why: never leave the app silent if a step failed mid-fade.
      await player.setVolume(volume)
    }
  }

  private async rampPlayer(
    player: MusicPlayerControl,
    from: number,
    to: number,
    durationMs: number
  ): Promise<void> {
    for (let step = 1; step <= FADE_STEPS; step++) {
      await player.setVolume(from + ((to - from) * step) / FADE_STEPS)
      if (step < FADE_STEPS) {
        await this.options.sleep(durationMs / FADE_STEPS)
      }
    }
  }

  private async fade(
    session: ObsSession,
    inputName: string,
    from: number,
    to: number
  ): Promise<void> {
    for (let step = 1; step <= FADE_STEPS; step++) {
      await session.request('SetInputVolume', {
        inputName,
        inputVolumeMul: from + ((to - from) * step) / FADE_STEPS
      })
      if (step < FADE_STEPS) {
        await this.options.sleep(FADE_MS / FADE_STEPS)
      }
    }
  }
}
