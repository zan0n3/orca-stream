// Sound-check analysis for the Audio tab: windows of OBS levels in, pass/warn/fail findings out.
import {
  clampFaderDb,
  CLIP_PEAK_DB,
  FADER_MAX_DB,
  MUSIC_ALONE_TARGET_RMS_DB,
  MUSIC_UNDER_VOICE_DB,
  SUNO_ALONE_TARGET_RMS_DB,
  VOICE_MIN_PEAK_DB,
  VOICE_TARGET_RMS_DB,
  type StreamAudioChannel,
  type StreamAudioCheckId,
  type StreamAudioCheckResult,
  type StreamAudioCheckStatus,
  type StreamAudioFinding,
  type StreamAudioLevel
} from './stream-audio'

/** Summary of one input's samples over a check window. */
export type StreamAudioWindow = {
  /** Highest post-fader peak seen. */
  peakDb: number
  /** Loud-part average: the 90th percentile of RMS, so pauses between words don't drag it down. */
  activeRmsDb: number
  /** Share of samples above -50 dBFS (0-1): whether someone was talking. */
  activity: number
  /** Share of samples above -80 dBFS (0-1): whether anything played at all, however quiet. */
  presence: number
}

// Why so low: a music bed sits ~35 dB under 0, and a quiet fader pushes it past -50; only digital silence is below this.
const PRESENCE_FLOOR_DB = -80

export function summarizeWindow(samples: StreamAudioLevel[]): StreamAudioWindow {
  if (samples.length === 0) {
    return {
      peakDb: Number.NEGATIVE_INFINITY,
      activeRmsDb: Number.NEGATIVE_INFINITY,
      activity: 0,
      presence: 0
    }
  }
  const rms = samples.map((sample) => sample.rmsDb).sort((a, b) => a - b)
  return {
    peakDb: Math.max(...samples.map((sample) => sample.peakDb)),
    activeRmsDb: rms[Math.min(rms.length - 1, Math.floor(rms.length * 0.9))],
    activity: samples.filter((sample) => sample.rmsDb > -50).length / samples.length,
    presence: samples.filter((sample) => sample.rmsDb > PRESENCE_FLOOR_DB).length / samples.length
  }
}

function formatDb(db: number): string {
  return Number.isFinite(db) ? `${db.toFixed(0)} dB` : 'silence'
}

function worst(findings: StreamAudioFinding[]): StreamAudioCheckStatus {
  if (findings.some((finding) => finding.status === 'fail')) {
    return 'fail'
  }
  return findings.some((finding) => finding.status === 'warn') ? 'warn' : 'pass'
}

export function checkResult(
  id: StreamAudioCheckId,
  findings: StreamAudioFinding[]
): StreamAudioCheckResult {
  return { id, status: worst(findings), findings }
}

/** Mic while the streamer talks: heard, not clipping, average near the voice target. */
export function analyzeVoice(
  input: StreamAudioChannel,
  window: StreamAudioWindow
): StreamAudioFinding[] {
  if (input.muted) {
    return [
      { status: 'fail', message: `${input.name} is muted in OBS, so viewers can't hear you.` }
    ]
  }
  if (window.activity < 0.1) {
    return [
      {
        status: 'fail',
        message: `Heard almost nothing from ${input.name}. Check the mic is plugged in and is the right device.`,
        suggestion: input.volumeDb < -20 ? { input: input.name, volumeDb: FADER_MAX_DB } : undefined
      }
    ]
  }
  const target = clampFaderDb(input.volumeDb + (VOICE_TARGET_RMS_DB - window.activeRmsDb))
  if (window.peakDb > CLIP_PEAK_DB) {
    return [
      {
        status: 'fail',
        message: `Your voice is clipping (peaks at ${formatDb(window.peakDb)}); it will sound distorted.`,
        suggestion: { input: input.name, volumeDb: Math.min(target, input.volumeDb - 6) }
      }
    ]
  }
  const off = window.activeRmsDb - VOICE_TARGET_RMS_DB
  if (window.peakDb < VOICE_MIN_PEAK_DB || off < -6) {
    const needsGain = target >= FADER_MAX_DB && input.volumeDb >= FADER_MAX_DB - 0.5
    return [
      {
        status: 'warn',
        message: needsGain
          ? `Your voice is quiet (${formatDb(window.activeRmsDb)} average) even with the fader at 0 dB. Raise the mic's input gain in the system mixer, or add a Gain filter in OBS.`
          : `Your voice is quiet (${formatDb(window.activeRmsDb)} average, aim for about ${VOICE_TARGET_RMS_DB} dB).`,
        suggestion: needsGain ? undefined : { input: input.name, volumeDb: target }
      }
    ]
  }
  if (off > 6) {
    return [
      {
        status: 'warn',
        message: `Your voice is loud (${formatDb(window.activeRmsDb)} average, aim for about ${VOICE_TARGET_RMS_DB} dB).`,
        suggestion: { input: input.name, volumeDb: target }
      }
    ]
  }
  return [
    {
      status: 'pass',
      message: `Voice level is good: ${formatDb(window.activeRmsDb)} average, peaks at ${formatDb(window.peakDb)}.`
    }
  ]
}

/** How a music source should sit: the Spotify bed, or a Suno song featured on stream. */
type MusicProfile = {
  label: string
  targetRmsDb: number
  missing: (inputName: string) => string
  tooLoud: string
  /** Advice when even 0 dB on the fader is not loud enough. */
  maxedHint: string
}

const MUSIC_BED: MusicProfile = {
  label: 'Music',
  targetRmsDb: MUSIC_ALONE_TARGET_RMS_DB,
  missing: (name) =>
    `No music heard on ${name}. Start a StreamBeats playlist, then run this again.`,
  tooLoud: 'too loud for a background bed',
  maxedHint: " The fader can't go past 0 dB, so also turn up the music app's own volume."
}

const SUNO_SONG: MusicProfile = {
  label: 'The Suno song',
  targetRmsDb: SUNO_ALONE_TARGET_RMS_DB,
  missing: (name) =>
    `No song heard on ${name}. Press Send to stream on a song in the Suno tab, then run this again while it plays.`,
  tooLoud: 'louder than it should be next to your voice',
  maxedHint: " The fader can't go past 0 dB, so add a Gain filter to it in OBS."
}

/** Music on its own: playing, not clipping, sitting at its target. */
export function analyzeMusic(
  input: StreamAudioChannel,
  window: StreamAudioWindow,
  profile: MusicProfile = MUSIC_BED
): StreamAudioFinding[] {
  if (input.muted) {
    return [{ status: 'warn', message: `${input.name} is muted in OBS, so viewers hear no music.` }]
  }
  if (window.presence < 0.3) {
    return [{ status: 'warn', message: profile.missing(input.name) }]
  }
  const target = clampFaderDb(input.volumeDb + (profile.targetRmsDb - window.activeRmsDb))
  const off = window.activeRmsDb - profile.targetRmsDb
  if (window.peakDb > CLIP_PEAK_DB || off > 4) {
    return [
      {
        status: 'warn',
        message: `${profile.label} is ${profile.tooLoud} (${formatDb(window.activeRmsDb)}, aim for about ${profile.targetRmsDb} dB).`,
        suggestion: { input: input.name, volumeDb: target }
      }
    ]
  }
  if (off < -8) {
    const maxed = input.volumeDb + -off > FADER_MAX_DB
    return [
      {
        status: 'warn',
        message: `${profile.label} is very quiet, so viewers will barely hear it (${formatDb(window.activeRmsDb)}, aim for about ${profile.targetRmsDb} dB).${maxed ? profile.maxedHint : ''}`,
        suggestion: { input: input.name, volumeDb: target }
      }
    ]
  }
  return [
    { status: 'pass', message: `${profile.label} level is good: ${formatDb(window.activeRmsDb)}.` }
  ]
}

/** A Suno song sent to stream, on its own. */
export function analyzeSuno(
  input: StreamAudioChannel,
  window: StreamAudioWindow
): StreamAudioFinding[] {
  return analyzeMusic(input, window, SUNO_SONG)
}

/** Voice and music together: the voice should stay clearly on top (less so for a featured song). */
export function analyzeBalance(
  mic: StreamAudioChannel,
  voice: StreamAudioWindow,
  music: StreamAudioChannel,
  bed: StreamAudioWindow,
  underVoiceDb: number = MUSIC_UNDER_VOICE_DB
): StreamAudioFinding[] {
  if (voice.activity < 0.1 || bed.presence < 0.3) {
    return [
      {
        status: 'warn',
        message:
          'Need both talking and music playing to compare them. Play music and talk for the whole check.'
      }
    ]
  }
  const gap = voice.activeRmsDb - bed.activeRmsDb
  if (gap < underVoiceDb - 5) {
    return [
      {
        status: gap < 3 ? 'fail' : 'warn',
        message: `Music is only ${gap.toFixed(0)} dB under your voice; aim for about ${underVoiceDb} dB so chat can follow you.`,
        suggestion: {
          input: music.name,
          volumeDb: clampFaderDb(music.volumeDb - (underVoiceDb - gap))
        }
      }
    ]
  }
  if (gap > underVoiceDb + 10) {
    return [
      {
        status: 'warn',
        message: `Music is ${gap.toFixed(0)} dB under your voice, so viewers will barely hear it.`,
        suggestion: {
          input: music.name,
          volumeDb: clampFaderDb(music.volumeDb + (gap - underVoiceDb))
        }
      }
    ]
  }
  return [
    {
      status: 'pass',
      message: `Good balance: ${music.name} sits ${gap.toFixed(0)} dB under ${mic.name}.`
    }
  ]
}

// Kinds that capture everything the computer plays.
const DESKTOP_CAPTURE_KINDS = new Set([
  'pulse_output_capture',
  'pipewire-desktop-audio-capture',
  'wasapi_output_capture',
  'coreaudio_output_capture'
])

/** Static setup problems: missing or muted inputs and double-captured audio. */
export function analyzeSetup(
  channels: StreamAudioChannel[],
  names: { mic: string | null; music: string | null; suno: string | null }
): StreamAudioFinding[] {
  const findings: StreamAudioFinding[] = []
  const byName = new Map(channels.map((channel) => [channel.name, channel]))
  const mic = names.mic ? byName.get(names.mic) : undefined
  if (!mic) {
    findings.push({ status: 'fail', message: 'No microphone input found in OBS.' })
  } else if (mic.muted) {
    findings.push({ status: 'fail', message: `${mic.name} is muted in OBS.` })
  } else if (mic.volumeDb < -20) {
    findings.push({
      status: 'warn',
      message: `${mic.name} fader is very low (${formatDb(mic.volumeDb)}). Run the mic check to set it.`
    })
  }
  const music = names.music ? byName.get(names.music) : undefined
  if (!music) {
    findings.push({ status: 'warn', message: 'No music input (Spotify) found in OBS.' })
  } else if (music.muted) {
    findings.push({ status: 'warn', message: `${music.name} is muted in OBS.` })
  }
  // Why skip the music input: it is an output capture too, but of its own sink (e.g. a Spotify-only loopback).
  const desktop = channels.filter(
    (channel) =>
      DESKTOP_CAPTURE_KINDS.has(channel.kind) && !channel.muted && channel.name !== music?.name
  )
  if (desktop.length > 0 && music) {
    findings.push({
      status: 'warn',
      message: `${desktop.map((channel) => channel.name).join(', ')} captures all desktop sound, so music and Orca previews can be heard twice or leak onto the stream. Mute it if ${music.name} already carries the music.`
    })
  }
  const suno = names.suno ? byName.get(names.suno) : undefined
  if (!suno) {
    findings.push({
      status: 'pass',
      message: 'The Suno track source is created the first time you send a song to stream.'
    })
  } else if (suno.muted) {
    findings.push({
      status: 'warn',
      message: `${suno.name} is muted in OBS, so songs sent to stream are silent.`
    })
  }
  if (findings.every((finding) => finding.status === 'pass')) {
    findings.unshift({ status: 'pass', message: 'Mic and music inputs are present and unmuted.' })
  }
  return findings
}
