import { ipcMain, type WebContents } from 'electron'
import type { StreamPreviewState } from '../../shared/stream-preview'
import { readObsWebsocketConfig } from '../obs/obs-websocket-config'
import { openObsSession } from '../obs/obs-websocket-session'
import { StreamPreview } from '../obs/stream-preview'

export function registerStreamPreviewHandlers(): void {
  // Why per renderer: frames are ~60 KB each, so only windows showing the Stream tab receive them.
  const watching = new Map<number, WebContents>()
  const send = (channel: string, payload: unknown): void => {
    for (const contents of watching.values()) {
      if (!contents.isDestroyed()) {
        contents.send(channel, payload)
      }
    }
  }
  const preview = new StreamPreview({
    openSession: async (options) => {
      const config = await readObsWebsocketConfig()
      return openObsSession(config.url, config.password, options)
    },
    onState: (state) => send('streamPreview:changed', state),
    onFrame: (frame) => send('streamPreview:frame', frame)
  })

  for (const channel of [
    'streamPreview:watch',
    'streamPreview:unwatch',
    'streamPreview:setScene'
  ]) {
    ipcMain.removeHandler(channel)
  }
  ipcMain.handle('streamPreview:watch', (event): Promise<StreamPreviewState> => {
    const contents = event.sender
    if (watching.has(contents.id)) {
      return Promise.resolve(preview.getState())
    }
    watching.set(contents.id, contents)
    contents.once('destroyed', () => {
      if (watching.delete(contents.id)) {
        preview.unwatch()
      }
    })
    return preview.watch()
  })
  ipcMain.handle('streamPreview:unwatch', (event): void => {
    if (watching.delete(event.sender.id)) {
      preview.unwatch()
    }
  })
  ipcMain.handle(
    'streamPreview:setScene',
    (_event, sceneName: unknown): Promise<StreamPreviewState> => preview.setScene(String(sceneName))
  )
}
