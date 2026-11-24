import { ipcRenderer } from 'electron'
import type { StreamPreviewFrame, StreamPreviewState } from '../../shared/stream-preview'
import type { PreloadApi } from '../api-types'

export const streamPreviewApi = {
  watch: () => ipcRenderer.invoke('streamPreview:watch'),
  unwatch: () => ipcRenderer.invoke('streamPreview:unwatch'),
  setScene: (sceneName) => ipcRenderer.invoke('streamPreview:setScene', sceneName),
  onChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: StreamPreviewState): void =>
      callback(state)
    ipcRenderer.on('streamPreview:changed', listener)
    return () => ipcRenderer.removeListener('streamPreview:changed', listener)
  },
  onFrame: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, frame: StreamPreviewFrame): void =>
      callback(frame)
    ipcRenderer.on('streamPreview:frame', listener)
    return () => ipcRenderer.removeListener('streamPreview:frame', listener)
  }
} satisfies PreloadApi['streamPreview']
