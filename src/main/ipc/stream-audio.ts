import { ipcMain, type WebContents } from 'electron'
import {
  STREAM_AUDIO_CHECK_IDS,
  type StreamAudioCheckId,
  type StreamAudioCheckResult,
  type StreamAudioLevel,
  type StreamAudioState
} from '../../shared/stream-audio'
import { readObsWebsocketConfig } from '../obs/obs-websocket-config'
import { openObsSession } from '../obs/obs-websocket-session'
import { StreamAudioMixer } from '../obs/stream-audio-mixer'

const LEVEL_EPSILON_DB = 0.25

function checkId(value: unknown): StreamAudioCheckId | undefined {
  return STREAM_AUDIO_CHECK_IDS.find((id) => id === value)
}

function sameDb(a: number, b: number): boolean {
  if (a === b) {
    return true
  }
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < LEVEL_EPSILON_DB
}

function sameLevels(
  previous: Record<string, StreamAudioLevel> | null,
  next: Record<string, StreamAudioLevel>
): boolean {
  if (!previous) {
    return false
  }
  const prevKeys = Object.keys(previous)
  const nextKeys = Object.keys(next)
  if (prevKeys.length !== nextKeys.length) {
    return false
  }
  for (const key of nextKeys) {
    const a = previous[key]
    const b = next[key]
    if (!a || !sameDb(a.peakDb, b.peakDb) || !sameDb(a.rmsDb, b.rmsDb)) {
      return false
    }
  }
  return true
}

export function registerStreamAudioHandlers(): void {
  // Why per renderer: a reloaded or closed window never sends unwatch, so release it on destroy.
  const watching = new Map<number, { contents: WebContents; onDestroyed: () => void }>()
  let lastLevels: Record<string, StreamAudioLevel> | null = null
  const sendToWatchers = (channel: string, payload: unknown): void => {
    for (const { contents } of watching.values()) {
      if (!contents.isDestroyed()) {
        contents.send(channel, payload)
      }
    }
  }
  const mixer = new StreamAudioMixer({
    openSession: async (options) => {
      const config = await readObsWebsocketConfig()
      return openObsSession(config.url, config.password, options)
    },
    onState: (state) => sendToWatchers('streamAudio:changed', state),
    // Why value-compare: OBS pushes new level objects even during silence; skip idle 10 Hz IPC.
    onLevels: (levels) => {
      if (watching.size === 0 || sameLevels(lastLevels, levels)) {
        return
      }
      lastLevels = levels
      sendToWatchers('streamAudio:levels', levels)
    }
  })

  for (const channel of [
    'streamAudio:watch',
    'streamAudio:unwatch',
    'streamAudio:setVolume',
    'streamAudio:setMuted',
    'streamAudio:runCheck'
  ]) {
    ipcMain.removeHandler(channel)
  }
  ipcMain.handle('streamAudio:watch', (event): Promise<StreamAudioState> => {
    const contents = event.sender
    if (!watching.has(contents.id)) {
      const onDestroyed = (): void => {
        if (watching.delete(contents.id)) {
          mixer.unwatch()
        }
      }
      watching.set(contents.id, { contents, onDestroyed })
      contents.once('destroyed', onDestroyed)
      return mixer.watch()
    }
    return Promise.resolve(mixer.getState())
  })
  ipcMain.handle('streamAudio:unwatch', (event): void => {
    const entry = watching.get(event.sender.id)
    if (entry) {
      watching.delete(event.sender.id)
      entry.contents.removeListener('destroyed', entry.onDestroyed)
      mixer.unwatch()
    }
  })
  ipcMain.handle(
    'streamAudio:setVolume',
    (_event, inputName: unknown, volumeDb: unknown): Promise<StreamAudioState> =>
      mixer.setVolume(String(inputName), Math.min(26, Math.max(-100, Number(volumeDb) || 0)))
  )
  ipcMain.handle(
    'streamAudio:setMuted',
    (_event, inputName: unknown, muted: unknown): Promise<StreamAudioState> =>
      mixer.setMuted(String(inputName), muted === true)
  )
  ipcMain.handle('streamAudio:runCheck', (_event, id: unknown): Promise<StreamAudioCheckResult> => {
    const check = checkId(id)
    return check ? mixer.runCheck(check) : Promise.reject(new Error('Unknown sound check.'))
  })
}
