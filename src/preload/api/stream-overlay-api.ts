import type {
  StreamDeskDashboard,
  StreamModeState,
  StreamOverlayStatus
} from '../../shared/stream-overlay'
import type { StreamPrivacyState } from '../../shared/stream-privacy'

export type StreamOverlayApi = {
  getStatus: () => Promise<StreamOverlayStatus>
  onStatusChanged: (callback: (status: StreamOverlayStatus) => void) => () => void
  /** Stream stats and agent rows for the stream desk window. */
  getDashboard: () => Promise<StreamDeskDashboard>
  onDashboardChanged: (callback: (dashboard: StreamDeskDashboard) => void) => () => void
}

export type StreamModeApi = {
  getState: () => Promise<StreamModeState>
  start: () => Promise<StreamModeState>
  stop: () => Promise<StreamModeState>
  openHooksFolder: () => Promise<void>
  onChanged: (callback: (state: StreamModeState) => void) => () => void
  /** Opens (or focuses) the stream desk window without going live. */
  openDesk: () => Promise<void>
}

export type StreamPrivacyApi = {
  getState: () => Promise<StreamPrivacyState>
  set: (enabled: boolean) => Promise<StreamPrivacyState>
  onChanged: (callback: (state: StreamPrivacyState) => void) => () => void
}
