import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type { TwitchModAction, TwitchModState } from '../../../../shared/twitch-chat-moderation'

// Why poll: chat modes and shield mode can change from Twitch's own dashboard or another moderator.
const MOD_STATE_POLL_MS = 30_000

export type TwitchModTools = {
  state: TwitchModState | null
  busy: boolean
  run: (action: TwitchModAction) => Promise<boolean>
}

/** Twitch mod state and actions for the signed-in streamer; idle while `enabled` is false. */
export function useTwitchModTools(enabled: boolean): TwitchModTools {
  const [state, setState] = useState<TwitchModState | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setState(await window.api.twitchChat.getModState())
    } catch {
      // Why keep the last state: one failed poll should not blank the toolbar mid-stream.
    }
  }, [])

  useEffect(() => {
    if (!enabled) {
      setState(null)
      return
    }
    void refresh()
    const timer = setInterval(() => void refresh(), MOD_STATE_POLL_MS)
    return () => clearInterval(timer)
  }, [enabled, refresh])

  const run = useCallback(
    async (action: TwitchModAction): Promise<boolean> => {
      setBusy(true)
      try {
        const result = await window.api.twitchChat.moderate(action)
        if (!result.ok) {
          toast.error(result.error)
          return false
        }
        toast.success(result.message)
        void refresh()
        return true
      } catch {
        toast.error(
          translate('auto.components.streamDesk.mod.unreachable', 'Could not reach Twitch.')
        )
        return false
      } finally {
        setBusy(false)
      }
    },
    [refresh]
  )

  return useMemo(() => ({ state, busy, run }), [state, busy, run])
}
