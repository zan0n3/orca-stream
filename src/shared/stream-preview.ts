/** What the stream desk's Stream tab shows about OBS: program scene, output health and render load. */
export type StreamPreviewState = {
  connected: boolean
  error: string | null
  scene: string | null
  scenes: string[]
  streaming: boolean
  reconnecting: boolean
  recording: boolean
  /** Stream output timecode as OBS reports it (HH:MM:SS.mmm), null while offline. */
  timecode: string | null
  /** Outgoing bitrate measured between polls, null until two samples exist. */
  kbps: number | null
  /** 0..1 network congestion OBS reports for the stream output. */
  congestion: number | null
  /** Frames the stream output dropped (network) out of those it sent. */
  droppedFrames: number
  totalFrames: number
  fps: number | null
  cpuPercent: number | null
  /** Frames the renderer missed (GPU) and the encoder skipped (encoder lag). */
  renderSkippedFrames: number
  encoderSkippedFrames: number
}

/** One JPEG of the program output as a data URL. */
export type StreamPreviewFrame = { dataUrl: string; capturedAt: number }

export const EMPTY_STREAM_PREVIEW_STATE: StreamPreviewState = {
  connected: false,
  error: null,
  scene: null,
  scenes: [],
  streaming: false,
  reconnecting: false,
  recording: false,
  timecode: null,
  kbps: null,
  congestion: null,
  droppedFrames: 0,
  totalFrames: 0,
  fps: null,
  cpuPercent: null,
  renderSkippedFrames: 0,
  encoderSkippedFrames: 0
}

/** Health verdict for the Stream tab's status chips; thresholds follow OBS's own stats dock colors. */
export function streamHealth(state: StreamPreviewState): 'good' | 'warn' | 'bad' | 'offline' {
  if (!state.connected || !state.streaming) {
    return 'offline'
  }
  const dropped = state.totalFrames > 0 ? state.droppedFrames / state.totalFrames : 0
  if (state.reconnecting || dropped >= 0.05 || (state.congestion ?? 0) >= 0.5) {
    return 'bad'
  }
  if (dropped >= 0.01 || (state.congestion ?? 0) >= 0.1) {
    return 'warn'
  }
  return 'good'
}
