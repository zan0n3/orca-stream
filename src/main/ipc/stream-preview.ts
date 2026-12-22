import { ipcMain, type WebContents } from 'electron'
import type { StreamPreviewState } from '../../shared/stream-preview'
import { readObsWebsocketConfig } from '../obs/obs-websocket-config'
import { openObsSession } from '../obs/obs-websocket-session'
import { StreamPreview } from '../obs/stream-preview'

export function registerStreamPreviewHandlers(): void {
  // Why per renderer: frames are tens of KB each, so only windows showing the Stream tab receive them.
  const watching = new Map<number, { contents: WebContents; onDestroyed: () => void }>()
  const send = (channel: string, payload: unknown): void => {
    for (const { contents } of watching.values()) {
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
    const onDestroyed = (): void => {
      if (watching.delete(contents.id)) {
        preview.unwatch()
      }
    }
    watching.set(contents.id, { contents, onDestroyed })
    contents.once('destroyed', onDestroyed)
    return preview.watch()
  })
  ipcMain.handle('streamPreview:unwatch', (event): void => {
    const entry = watching.get(event.sender.id)
    if (entry) {
      watching.delete(event.sender.id)
      entry.contents.removeListener('destroyed', entry.onDestroyed)
      preview.unwatch()
    }
  })
  ipcMain.handle(
    'streamPreview:setScene',
    (_event, sceneName: unknown): Promise<StreamPreviewState> => preview.setScene(String(sceneName))
  )
}
