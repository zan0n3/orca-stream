import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { StreamDeskDashboard } from '../../../../shared/stream-overlay'
import {
  EMPTY_STREAM_PREVIEW_STATE,
  type StreamPreviewFrame,
  type StreamPreviewState
} from '../../../../shared/stream-preview'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { useWindowStreamVisible } from '@/lib/window-activity/use-window-stream-visibility'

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

const clockListeners = new Set<() => void>()
let clockNow = Date.now()
let stopClock: (() => void) | null = null

function subscribeClock(listener: () => void): () => void {
  clockListeners.add(listener)
  if (clockListeners.size === 1) {
    clockNow = Date.now()
    stopClock = installWindowVisibilityInterval({
      run: () => {
        clockNow = Date.now()
        for (const entry of clockListeners) {
          entry()
        }
      },
      intervalMs: 1000
    })
  }
  return () => {
    clockListeners.delete(listener)
    if (clockListeners.size === 0) {
      stopClock?.()
      stopClock = null
    }
  }
}

function readClock(): number {
  return clockNow
}

/** Shared 1s clock so only leaf elapsed-time spans re-render each second. */
export function useNow(): number {
  return useSyncExternalStore(subscribeClock, readClock, readClock)
}

/** OBS program preview and output health while the Stream tab is visible; frames bypass React state via callback. */
export function useStreamPreview(onFrame: (frame: StreamPreviewFrame) => void): {
  state: StreamPreviewState
  available: boolean
  setScene: (sceneName: string) => Promise<void>
} {
  const api = window.api.streamPreview
  const visible = useWindowStreamVisible()
  const [state, setState] = useState<StreamPreviewState>(EMPTY_STREAM_PREVIEW_STATE)
  useEffect(() => {
    if (!api || !visible) {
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
        onFrame(next)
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
  }, [api, onFrame, visible])
  const setScene = useCallback(
    async (sceneName: string): Promise<void> => {
      if (api) {
        setState(await api.setScene(sceneName))
      }
    },
    [api]
  )
  return { state, available: Boolean(api), setScene }
}
