import {
  analyzeBalance,
  analyzeMusic,
  analyzeSuno,
  analyzeVoice,
  checkResult,
  summarizeWindow
} from '../../shared/stream-audio-checks'
import {
  mulToDb,
  SUNO_UNDER_VOICE_DB,
  type StreamAudioChannel,
  type StreamAudioCheckId,
  type StreamAudioCheckResult,
  type StreamAudioLevel
} from '../../shared/stream-audio'
import { payloadField, payloadString } from '../../shared/stream-payload-fields'
import type { ObsSession } from './obs-websocket-session'
import { SUNO_OBS_INPUT } from './suno-stream-player'

export function gradeRecordedAudioCheck(
  id: Exclude<StreamAudioCheckId, 'setup'>,
  channels: { mic?: StreamAudioChannel; music?: StreamAudioChannel; suno?: StreamAudioChannel },
  samples: Record<string, StreamAudioLevel[]>
): StreamAudioCheckResult {
  const window = (name: string) => summarizeWindow(samples[name] ?? [])
  const { mic, music, suno } = channels
  if (id === 'mic' && mic) {
    return checkResult(id, analyzeVoice(mic, window(mic.name)))
  }
  if (id === 'music' && music) {
    return checkResult(id, analyzeMusic(music, window(music.name)))
  }
  if (id === 'suno' && suno) {
    return checkResult(id, analyzeSuno(suno, window(suno.name)))
  }
  if (!mic) {
    return checkResult(id, [])
  }
  // Why Suno first: a song sent to stream pauses Spotify, so it is what the voice competes with.
  if (suno && window(suno.name).presence >= 0.3) {
    return checkResult(
      id,
      analyzeBalance(mic, window(mic.name), suno, window(suno.name), SUNO_UNDER_VOICE_DB)
    )
  }
  if (music) {
    return checkResult(id, analyzeBalance(mic, window(mic.name), music, window(music.name)))
  }
  return checkResult(id, [])
}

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

export function decodeInputVolumeMeters(inputs: unknown[]): Record<string, StreamAudioLevel> {
  const levels: Record<string, StreamAudioLevel> = {}
  for (const input of inputs) {
    const name = payloadString(input, 'inputName')
    if (name) {
      levels[name] = meterLevel(payloadField(input, 'inputLevelsMul'))
    }
  }
  return levels
}

/** Fetches every OBS input that exposes audio volume/mute state concurrently. */
export async function fetchObsAudioChannels(session: ObsSession): Promise<StreamAudioChannel[]> {
  const list = await session.request('GetInputList')
  const inputs = Array.isArray(list.inputs) ? list.inputs : []
  const resolved = await Promise.all(
    inputs.map(async (input): Promise<StreamAudioChannel | null> => {
      const name = payloadString(input, 'inputName')
      if (!name) {
        return null
      }
      try {
        const [volume, mute] = await Promise.all([
          session.request('GetInputVolume', { inputName: name }),
          session.request('GetInputMute', { inputName: name })
        ])
        return {
          name,
          kind:
            payloadString(input, 'unversionedInputKind') ?? payloadString(input, 'inputKind') ?? '',
          volumeDb: Number(volume.inputVolumeDb),
          muted: mute.inputMuted === true
        }
      } catch {
        // Inputs without audio (captures, images) reject volume requests.
        return null
      }
    })
  )
  return resolved.filter((channel): channel is StreamAudioChannel => channel !== null)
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
