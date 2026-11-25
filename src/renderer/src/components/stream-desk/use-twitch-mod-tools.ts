import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type { TwitchModAction, TwitchModState } from '../../../../shared/twitch-chat-moderation'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'

// Why poll: chat modes and shield mode can change from Twitch's own dashboard or another moderator.
const MOD_STATE_POLL_MS = 30_000

export type TwitchModTools = {
  state: TwitchModState | null
  busy: boolean
  run: (action: TwitchModAction) => Promise<boolean>
}

/** Twitch mod state and actions for the signed-in streamer; idle while `enabled` is false. */

async function runModAction(action: TwitchModAction): Promise<boolean> {
  try {
    const result = await window.api.twitchChat.moderate(action)
    if (!result.ok) {
      toast.error(result.error)
      return false
    }
    toast.success(result.message)
    return true
  } catch {
    toast.error(translate('auto.components.streamDesk.mod.unreachable', 'Could not reach Twitch.'))
    return false
  }
}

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
      return
    }
    void refresh()
    return installWindowVisibilityInterval({
      run: () => void refresh(),
      intervalMs: MOD_STATE_POLL_MS
    })
  }, [enabled, refresh])

  const run = useCallback(
    async (action: TwitchModAction): Promise<boolean> => {
      setBusy(true)
      const done = await runModAction(action)
      if (done) {
        void refresh()
      }
      setBusy(false)
      return done
    },
    [refresh]
  )

  // Why derived: signed out shows no mod state without an effect clearing it.
  const visibleState = enabled ? state : null
  return useMemo(() => ({ state: visibleState, busy, run }), [visibleState, busy, run])
}
