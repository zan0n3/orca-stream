import { mulToDb, type StreamAudioChannel, type StreamAudioLevel } from '../../shared/stream-audio'
import { SUNO_OBS_INPUT } from './suno-stream-player'

/** Turns one InputVolumeMeters entry into a post-fader peak/RMS across its channels. */
export function meterLevel(levelsMul: unknown): StreamAudioLevel {
  const channels = Array.isArray(levelsMul) ? levelsMul : []
  let rms = 0
  let peak = 0
  for (const channel of channels) {
    if (Array.isArray(channel)) {
      rms = Math.max(rms, Number(channel[0]) || 0)
      peak = Math.max(peak, Number(channel[1]) || 0)
    }
  }
  return { rmsDb: mulToDb(rms), peakDb: mulToDb(peak) }
}

export function pickAudioRoles(channels: StreamAudioChannel[]): {
  mic: string | null
  music: string | null
  suno: string | null
} {
  const names = channels.map((channel) => channel.name).filter((name) => name !== SUNO_OBS_INPUT)
  const mic =
    names.find((name) => /\bmic|microphone/i.test(name)) ??
    channels.find((channel) => /input_capture|audio-input/.test(channel.kind))?.name ??
    null
  const music =
    names.find((name) => /spotify/i.test(name)) ?? names.find((name) => /music/i.test(name)) ?? null
  const suno = channels.some((channel) => channel.name === SUNO_OBS_INPUT) ? SUNO_OBS_INPUT : null
  return { mic, music, suno }
}
