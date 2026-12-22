import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useWindowStreamVisible } from '@/lib/window-activity/use-window-stream-visibility'
import type {
  StreamAudioCheckId,
  StreamAudioCheckResult,
  StreamAudioState
} from '../../../../shared/stream-audio'
import { setStreamAudioLevels } from './stream-audio-level-store'
import { sunoErrorMessage } from './use-suno-music'

const DISCONNECTED: StreamAudioState = {
  connected: false,
  channels: [],
  error: null
}

async function runAudioCheck(id: StreamAudioCheckId): Promise<StreamAudioCheckResult | null> {
  try {
    return await window.api.streamAudio.runCheck(id)
  } catch (error) {
    toast.error(sunoErrorMessage(error))
    return null
  }
}

/** OBS mixer state while the Audio tab is open, plus the sound checks. Live levels go to the level store. */
export function useStreamAudio(): {
  state: StreamAudioState
  running: StreamAudioCheckId | null
  results: Partial<Record<StreamAudioCheckId, StreamAudioCheckResult>>
  setVolume: (inputName: string, volumeDb: number) => void
  setMuted: (inputName: string, muted: boolean) => void
  runCheck: (id: StreamAudioCheckId) => Promise<void>
} {
  const api = window.api.streamAudio
  const visible = useWindowStreamVisible()
  const [state, setState] = useState<StreamAudioState>(DISCONNECTED)
  const [running, setRunning] = useState<StreamAudioCheckId | null>(null)
  const [results, setResults] = useState<
    Partial<Record<StreamAudioCheckId, StreamAudioCheckResult>>
  >({})

  useEffect(() => {
    if (!visible) {
      return
    }
    let cancelled = false
    const offState = api.onChanged(setState)
    const offLevels = api.onLevels(setStreamAudioLevels)
    void api.watch().then(
      (next) => {
        if (!cancelled) {
          setState(next)
        }
      },
      () => {}
    )
    return () => {
      cancelled = true
      offState()
      offLevels()
      setStreamAudioLevels({})
      void api.unwatch()
    }
  }, [api, visible])

  const setVolume = useCallback((inputName: string, volumeDb: number) => {
    void window.api.streamAudio
      .setVolume(inputName, volumeDb)
      .catch((error: unknown) => toast.error(sunoErrorMessage(error)))
  }, [])

  const setMuted = useCallback((inputName: string, muted: boolean) => {
    void window.api.streamAudio
      .setMuted(inputName, muted)
      .catch((error: unknown) => toast.error(sunoErrorMessage(error)))
  }, [])

  const runCheck = useCallback(async (id: StreamAudioCheckId): Promise<void> => {
    setRunning(id)
    const result = await runAudioCheck(id)
    if (result) {
      setResults((previous) => ({ ...previous, [id]: result }))
    }
    setRunning(null)
  }, [])

  return { state, running, results, setVolume, setMuted, runCheck }
}
