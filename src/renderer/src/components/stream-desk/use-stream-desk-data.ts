import { useCallback, useEffect, useState } from 'react'
import type { StreamDeskDashboard } from '../../../../shared/stream-overlay'
import {
  EMPTY_STREAM_PREVIEW_STATE,
  type StreamPreviewFrame,
  type StreamPreviewState
} from '../../../../shared/stream-preview'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'

/** Twitch stats and agent rows; null until the first answer. */
export function useStreamDeskDashboard(): StreamDeskDashboard | null {
  const [dashboard, setDashboard] = useState<StreamDeskDashboard | null>(null)
  useEffect(() => {
    const api = window.api.streamOverlay
    // Why guard: a renderer hot reload can run before the main process has this API.
    if (!api.getDashboard) {
      return
    }
    let disposed = false
    let pushed = false
    const unsubscribe = api.onDashboardChanged((next) => {
      pushed = true
      if (!disposed) {
        setDashboard(next)
      }
    })
    void api.getDashboard().then(
      (next) => {
        if (!disposed && !pushed) {
          setDashboard(next)
        }
      },
      () => {}
    )
    return () => {
      disposed = true
      unsubscribe()
    }
  }, [])
  return dashboard
}

/** Ticks once per interval so elapsed-time labels stay current. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    return installWindowVisibilityInterval({ run: () => setNow(Date.now()), intervalMs })
  }, [intervalMs])
  return now
}

/** OBS program preview and output health while the Stream tab is mounted. */
export function useStreamPreview(): {
  state: StreamPreviewState
  frame: StreamPreviewFrame | null
  available: boolean
  setScene: (sceneName: string) => Promise<void>
} {
  const api = window.api.streamPreview
  const [state, setState] = useState<StreamPreviewState>(EMPTY_STREAM_PREVIEW_STATE)
  const [frame, setFrame] = useState<StreamPreviewFrame | null>(null)
  useEffect(() => {
    if (!api) {
      return
    }
    let disposed = false
    const offState = api.onChanged((next) => {
      if (!disposed) {
        setState(next)
      }
    })
    const offFrame = api.onFrame((next) => {
      if (!disposed) {
        setFrame(next)
      }
    })
    void api.watch().then(
      (next) => {
        if (!disposed) {
          setState(next)
        }
      },
      () => {}
    )
    return () => {
      disposed = true
      offState()
      offFrame()
      void api.unwatch()
    }
  }, [api])
  const setScene = useCallback(
    async (sceneName: string): Promise<void> => {
      if (api) {
        setState(await api.setScene(sceneName))
      }
    },
    [api]
  )
  return { state, frame, available: Boolean(api), setScene }
}
