import { ipcRenderer } from 'electron'
import type { YouTubeChatMessage, YouTubeChatState } from '../../shared/youtube-live-chat'
import type { PreloadApi } from '../api-types'

export const youtubeChatApi = {
  getState: () => ipcRenderer.invoke('youtubeChat:getState'),
  getMessages: () => ipcRenderer.invoke('youtubeChat:getMessages'),
  onStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: YouTubeChatState): void =>
      callback(state)
    ipcRenderer.on('youtubeChat:stateChanged', listener)
    return () => ipcRenderer.removeListener('youtubeChat:stateChanged', listener)
  },
  onMessagesChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, messages: YouTubeChatMessage[]): void =>
      callback(messages)
    ipcRenderer.on('youtubeChat:messagesChanged', listener)
    return () => ipcRenderer.removeListener('youtubeChat:messagesChanged', listener)
  },
  setBounds: (bounds) => ipcRenderer.send('youtubeChat:setBounds', bounds),
  setVideo: (input) => ipcRenderer.invoke('youtubeChat:setVideo', String(input)),
  recheck: () => ipcRenderer.invoke('youtubeChat:recheck')
} satisfies PreloadApi['youtubeChat']
