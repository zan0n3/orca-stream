import type { StreamPreviewFrame, StreamPreviewState } from '../../shared/stream-preview'

export type StreamPreviewApi = {
  /** Connects to OBS while the stream desk's Stream tab is open and starts frame updates. */
  watch: () => Promise<StreamPreviewState>
  unwatch: () => Promise<void>
  /** Switches the live program scene. */
  setScene: (sceneName: string) => Promise<StreamPreviewState>
  onChanged: (callback: (state: StreamPreviewState) => void) => () => void
  onFrame: (callback: (frame: StreamPreviewFrame) => void) => () => void
}
