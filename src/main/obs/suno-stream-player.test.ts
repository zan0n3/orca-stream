import { describe, expect, it } from 'vitest'
import type { ObsSession } from './obs-websocket-session'
import { SUNO_OBS_INPUT, SunoStreamPlayer } from './suno-stream-player'
import type { MusicPlayerControl } from './spotify-player-control'
import { payloadField } from '../../shared/stream-payload-fields'

function fakeObs(options: {
  mediaStates: string[]
  hasSunoInput?: boolean
  musicPlayer?: MusicPlayerControl
  /** What OBS reports once `mediaStates` runs out. */
  laterMediaState?: string
}) {
  const calls: [string, Record<string, unknown> | undefined][] = []
  const mediaStates = [...options.mediaStates]
  let closed = 0
  const session: ObsSession = {
    request: async (type, data) => {
      calls.push([type, data])
      switch (type) {
        case 'GetInputList':
          return {
            inputs: [
              { inputName: 'Fifine microphone' },
              { inputName: 'Spotify music' },
              ...(options.hasSunoInput ? [{ inputName: SUNO_OBS_INPUT }] : [])
            ]
          }
        case 'GetCurrentProgramScene':
          return { sceneName: 'Main' }
        case 'GetSceneList':
          return { scenes: [{ sceneName: 'Main' }, { sceneName: 'BRB' }] }
        case 'GetSceneItemList':
          return {
            sceneItems:
              data?.sceneName === 'Main' && options.hasSunoInput
                ? [{ sourceName: SUNO_OBS_INPUT }]
                : []
          }
        case 'GetInputMute':
          return { inputMuted: false }
        case 'GetInputVolume':
          return { inputVolumeMul: 0.5 }
        case 'GetMediaInputStatus':
          return {
            mediaState: mediaStates.shift() ?? options.laterMediaState ?? 'OBS_MEDIA_STATE_ENDED'
          }
        default:
          return {}
      }
    },
    close: () => {
      closed++
    }
  }
  const player = new SunoStreamPlayer({
    openSession: async () => session,
    onChange: () => {},
    musicPlayer: options.musicPlayer,
    // Why a real tick for endless songs: an instant sleep would spin the poll loop without yielding.
    sleep: options.laterMediaState
      ? () => new Promise((resolve) => setTimeout(resolve, 0))
      : async () => {}
  })
  const musicVolumes = () =>
    calls
      .filter(([type, data]) => type === 'SetInputVolume' && data?.inputName === 'Spotify music')
      .map(([, data]) => Number(data?.inputVolumeMul))
  return { player, calls, mediaStates, musicVolumes, closed: () => closed }
}

async function until(check: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !check(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  expect(check()).toBe(true)
}

async function settle(player: SunoStreamPlayer): Promise<void> {
  for (let i = 0; i < 50 && player.getState().playing !== null; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

describe('SunoStreamPlayer', () => {
  it('creates the media source in every scene, ducks the music, then restores it when the song ends', async () => {
    const { player, calls, musicVolumes, closed } = fakeObs({
      mediaStates: ['OBS_MEDIA_STATE_OPENING', 'OBS_MEDIA_STATE_PLAYING', 'OBS_MEDIA_STATE_ENDED']
    })
    const started = await player.play('/music/Suno/song.mp3', 'song.mp3')
    expect(started).toMatchObject({ playing: 'song.mp3', error: null })
    expect(calls.find(([type]) => type === 'CreateInput')?.[1]).toMatchObject({
      sceneName: 'Main',
      inputKind: 'ffmpeg_source',
      inputSettings: { local_file: '/music/Suno/song.mp3', looping: false }
    })
    expect(
      calls.filter(([type]) => type === 'CreateSceneItem').map(([, data]) => data?.sceneName)
    ).toEqual(['Main', 'BRB'])
    expect(calls.find(([type]) => type === 'CreateSourceFilter')?.[1]).toMatchObject({
      sourceName: SUNO_OBS_INPUT,
      filterKind: 'color_filter_v2',
      filterSettings: { opacity: 0 }
    })

    await settle(player)
    expect(player.getState()).toEqual({ playing: null, busy: false, error: null, queue: [] })
    const volumes = musicVolumes()
    expect(volumes.at(11)).toBeCloseTo(0.06)
    expect(volumes.at(-1)).toBeCloseTo(0.5)
    expect(calls.findLast(([type]) => type === 'SetInputSettings')?.[1]).toEqual({
      inputName: SUNO_OBS_INPUT,
      inputSettings: { local_file: '' }
    })
    expect(closed()).toBe(1)
  })

  it('stops the song and restores the music when stopped early', async () => {
    const { player, calls, musicVolumes } = fakeObs({
      hasSunoInput: true,
      mediaStates: Array(100).fill('OBS_MEDIA_STATE_PLAYING')
    })
    await player.play('/music/Suno/song.mp3', 'song.mp3')
    expect(calls.some(([type]) => type === 'CreateInput')).toBe(false)
    const stopped = await player.stop()
    expect(stopped.playing).toBeNull()
    expect(
      calls.some(
        ([type, data]) =>
          type === 'TriggerMediaInputAction' &&
          data?.mediaAction === 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_STOP'
      )
    ).toBe(true)
    expect(musicVolumes().at(-1)).toBeCloseTo(0.5)
  })

  it('reports an error and restores the music when OBS cannot play the file', async () => {
    const { player, musicVolumes } = fakeObs({ mediaStates: ['OBS_MEDIA_STATE_ERROR'] })
    await player.play('/music/Suno/bad.mp3', 'bad.mp3')
    await settle(player)
    expect(player.getState().error).toBe('OBS could not play this file.')
    expect(musicVolumes().at(-1)).toBeCloseTo(0.5)
  })

  it('pauses a playing music app instead of ducking, then fades it back in', async () => {
    const events: string[] = []
    let playing = true
    let volume = 0.6
    const musicPlayer: MusicPlayerControl = {
      isPlaying: async () => playing,
      pause: async () => {
        events.push(`pause@${volume.toFixed(2)}`)
        playing = false
      },
      play: async () => {
        events.push(`play@${volume.toFixed(2)}`)
        playing = true
      },
      getVolume: async () => volume,
      setVolume: async (next) => {
        volume = next
      }
    }
    const { player, musicVolumes } = fakeObs({
      mediaStates: ['OBS_MEDIA_STATE_PLAYING', 'OBS_MEDIA_STATE_ENDED'],
      musicPlayer
    })
    await player.play('/music/Suno/song.mp3', 'song.mp3')
    expect(events).toEqual(['pause@0.00'])
    // Paused with its volume put back, and the OBS music input left alone.
    expect(volume).toBeCloseTo(0.6)
    expect(musicVolumes()).toEqual([])
    await settle(player)
    expect(events).toEqual(['pause@0.00', 'play@0.00'])
    expect(volume).toBeCloseTo(0.6)
    expect(playing).toBe(true)
  })

  it('leaves the music app alone when the streamer already resumed it', async () => {
    const events: string[] = []
    let playing = true
    const musicPlayer: MusicPlayerControl = {
      isPlaying: async () => playing,
      pause: async () => {
        events.push('pause')
        playing = false
      },
      play: async () => {
        events.push('play')
      },
      getVolume: async () => 0.6,
      setVolume: async () => {}
    }
    const { player } = fakeObs({
      hasSunoInput: true,
      mediaStates: Array(100).fill('OBS_MEDIA_STATE_PLAYING'),
      musicPlayer
    })
    await player.play('/music/Suno/song.mp3', 'song.mp3')
    playing = true
    await player.stop()
    expect(events).toEqual(['pause'])
  })

  it('sets the Suno fader only when it creates the source, then leaves it to the streamer', async () => {
    const sunoVolume = (calls: [string, Record<string, unknown> | undefined][]) =>
      calls.filter(
        ([type, data]) => type === 'SetInputVolume' && data?.inputName === SUNO_OBS_INPUT
      )
    const fresh = fakeObs({ mediaStates: ['OBS_MEDIA_STATE_ENDED'] })
    await fresh.player.play('/music/Suno/song.mp3', 'song.mp3')
    expect(sunoVolume(fresh.calls)).toHaveLength(1)
    const existing = fakeObs({ hasSunoInput: true, mediaStates: ['OBS_MEDIA_STATE_ENDED'] })
    await existing.player.play('/music/Suno/song.mp3', 'song.mp3')
    expect(sunoVolume(existing.calls)).toHaveLength(0)
  })

  it('plays queued songs back to back and only brings the music back after the last one', async () => {
    const { player, calls, mediaStates, musicVolumes } = fakeObs({
      hasSunoInput: true,
      mediaStates: [],
      laterMediaState: 'OBS_MEDIA_STATE_PLAYING'
    })
    await player.enqueue('/music/Suno/a.mp3', 'a.mp3')
    const queued = await player.enqueue('/music/Suno/b.mp3', 'b.mp3')
    expect(queued).toMatchObject({ playing: 'a.mp3', queue: [{ fileName: 'b.mp3' }] })
    const duckSteps = musicVolumes().length
    expect(musicVolumes().at(-1)).toBeCloseTo(0.06)

    mediaStates.push('OBS_MEDIA_STATE_ENDED')
    await until(() => player.getState().playing === 'b.mp3')
    expect(player.getState().queue).toEqual([])
    // Spotify stayed ducked across the handover.
    expect(musicVolumes()).toHaveLength(duckSteps)
    expect(
      calls
        .filter(([type]) => type === 'SetInputSettings')
        .map(([, data]) => payloadField(data?.inputSettings, 'local_file'))
    ).toEqual(['/music/Suno/a.mp3', '', '/music/Suno/b.mp3'])

    mediaStates.push('OBS_MEDIA_STATE_ENDED')
    await until(() => player.getState().playing === null && !player.getState().busy)
    expect(musicVolumes().at(-1)).toBeCloseTo(0.5)
  })

  it('skips to the next song, and Stop keeps the rest of the queue', async () => {
    const { player, musicVolumes } = fakeObs({
      hasSunoInput: true,
      mediaStates: [],
      laterMediaState: 'OBS_MEDIA_STATE_PLAYING'
    })
    await player.enqueue('/music/Suno/a.mp3', 'a.mp3')
    await player.enqueue('/music/Suno/b.mp3', 'b.mp3')
    await player.enqueue('/music/Suno/c.mp3', 'c.mp3')
    expect(await player.skip()).toMatchObject({ playing: 'b.mp3', queue: [{ fileName: 'c.mp3' }] })
    expect(await player.stop()).toMatchObject({
      playing: null,
      busy: false,
      error: null,
      queue: [{ fileName: 'c.mp3' }]
    })
    expect(musicVolumes().at(-1)).toBeCloseTo(0.5)
    expect(await player.skip()).toMatchObject({ playing: 'c.mp3', queue: [] })
    await player.stop()
  })

  it('reorders and removes queued songs by id, even when one song is queued twice', async () => {
    const { player } = fakeObs({
      hasSunoInput: true,
      mediaStates: [],
      laterMediaState: 'OBS_MEDIA_STATE_PLAYING'
    })
    for (const name of ['a', 'b', 'c', 'b']) {
      await player.enqueue(`/music/Suno/${name}.mp3`, `${name}.mp3`)
    }
    const names = (state: { queue: { fileName: string }[] }): string[] =>
      state.queue.map((song) => song.fileName)
    const [, , secondB] = player.getState().queue
    expect(names(await player.moveInQueue(secondB.id, -1))).toEqual(['b.mp3', 'b.mp3', 'c.mp3'])
    expect(names(await player.moveInQueue(secondB.id, -5))).toEqual(['b.mp3', 'b.mp3', 'c.mp3'])
    expect(names(await player.removeFromQueue(secondB.id))).toEqual(['b.mp3', 'c.mp3'])
    expect(player.getState().queue.some((song) => song.id === secondB.id)).toBe(false)
    await player.stop()
  })
})
