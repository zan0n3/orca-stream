import { ipcRenderer } from 'electron'
import type {
  StreamDeskDashboard,
  StreamModeState,
  StreamOverlayStatus
} from '../../shared/stream-overlay'
import type { StreamPrivacyState } from '../../shared/stream-privacy'
import type { PreloadApi } from '../api-types'

export const streamOverlayApi = {
  getStatus: (): Promise<StreamOverlayStatus> => ipcRenderer.invoke('streamOverlay:getStatus'),
  onStatusChanged: (callback: (status: StreamOverlayStatus) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: StreamOverlayStatus): void =>
      callback(status)
    ipcRenderer.on('streamOverlay:statusChanged', listener)
    return () => ipcRenderer.removeListener('streamOverlay:statusChanged', listener)
  },
  getDashboard: (): Promise<StreamDeskDashboard> =>
    ipcRenderer.invoke('streamOverlay:getDashboard'),
  onDashboardChanged: (callback: (dashboard: StreamDeskDashboard) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, dashboard: StreamDeskDashboard): void =>
      callback(dashboard)
    ipcRenderer.on('streamOverlay:dashboardChanged', listener)
    return () => ipcRenderer.removeListener('streamOverlay:dashboardChanged', listener)
  }
} satisfies PreloadApi['streamOverlay']

export const streamModeApi = {
  getState: (): Promise<StreamModeState> => ipcRenderer.invoke('streamMode:getState'),
  start: (): Promise<StreamModeState> => ipcRenderer.invoke('streamMode:start'),
  stop: (): Promise<StreamModeState> => ipcRenderer.invoke('streamMode:stop'),
  openHooksFolder: (): Promise<void> => ipcRenderer.invoke('streamMode:openHooksFolder'),
  openDesk: (): Promise<void> => ipcRenderer.invoke('streamMode:openDesk'),
  onChanged: (callback: (state: StreamModeState) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: StreamModeState): void =>
      callback(state)
    ipcRenderer.on('streamMode:changed', listener)
    return () => ipcRenderer.removeListener('streamMode:changed', listener)
  }
} satisfies PreloadApi['streamMode']

export const streamPrivacyApi = {
  getState: (): Promise<StreamPrivacyState> => ipcRenderer.invoke('streamPrivacy:getState'),
  set: (enabled: boolean): Promise<StreamPrivacyState> =>
    ipcRenderer.invoke('streamPrivacy:set', enabled),
  onChanged: (callback: (state: StreamPrivacyState) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: StreamPrivacyState): void =>
      callback(state)
    ipcRenderer.on('streamPrivacy:changed', listener)
    return () => ipcRenderer.removeListener('streamPrivacy:changed', listener)
  }
} satisfies PreloadApi['streamPrivacy']
