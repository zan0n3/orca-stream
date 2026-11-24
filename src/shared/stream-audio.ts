/** One OBS input that carries audio, as the Audio tab's mixboard shows it. */
export type StreamAudioChannel = {
  name: string
  kind: string
  /** Fader position in dB (0 = unity; OBS reports about -100 for silence). */
  volumeDb: number
  muted: boolean
}

/** Live level of one input: post-fader peak and RMS in dBFS (−Infinity when silent). */
export type StreamAudioLevel = { peakDb: number; rmsDb: number }

export type StreamAudioState = {
  connected: boolean
  channels: StreamAudioChannel[]
  error: string | null
}

export type StreamAudioCheckId = 'setup' | 'mic' | 'music' | 'suno' | 'balance'

export const STREAM_AUDIO_CHECK_IDS = ['setup', 'mic', 'music', 'suno', 'balance'] as const

/** How long each check listens (setup only reads OBS settings). */
export const STREAM_AUDIO_CHECK_SECONDS: Record<StreamAudioCheckId, number> = {
  setup: 0,
  mic: 6,
  music: 6,
  suno: 6,
  balance: 8
}

export type StreamAudioCheckStatus = 'pass' | 'warn' | 'fail'

export type StreamAudioFinding = {
  status: StreamAudioCheckStatus
  message: string
  /** A fader move that would fix it, offered as a one-click "Apply". */
  suggestion?: { input: string; volumeDb: number }
}

export type StreamAudioCheckResult = {
  id: StreamAudioCheckId
  status: StreamAudioCheckStatus
  findings: StreamAudioFinding[]
}

// Spoken-word streaming targets (dBFS, post-fader): peaks near -6, average voice near -18.
export const VOICE_TARGET_RMS_DB = -18
export const VOICE_MIN_PEAK_DB = -20
export const CLIP_PEAK_DB = -1
// Music bed sits well under the voice so chat can hear you over it.
export const MUSIC_UNDER_VOICE_DB = 15
export const MUSIC_ALONE_TARGET_RMS_DB = VOICE_TARGET_RMS_DB - MUSIC_UNDER_VOICE_DB
// A song sent to stream is the feature (Spotify is paused), so it sits closer to the voice than a bed.
export const SUNO_UNDER_VOICE_DB = 8
export const SUNO_ALONE_TARGET_RMS_DB = VOICE_TARGET_RMS_DB - SUNO_UNDER_VOICE_DB
export const FADER_MIN_DB = -60
export const FADER_MAX_DB = 0

export function mulToDb(mul: number): number {
  return mul > 0 ? 20 * Math.log10(mul) : Number.NEGATIVE_INFINITY
}

export function clampFaderDb(db: number): number {
  return Math.round(Math.min(FADER_MAX_DB, Math.max(FADER_MIN_DB, db)) * 10) / 10
}
