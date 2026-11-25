import { useEffect, useState } from 'react'
import { botRefKey, callBotRpc, type BotRef } from '@/lib/bot-hosts'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { BotBoardDocument, BotBoardReadResult } from '../../../../../shared/bots/bot-board'

/** A board to show: its page, or null until the bot writes one. */
export type BotBoardView = { document: BotBoardDocument | null }

// The page is the bot's file: its host is asked again this often while the chat and window show.
const BOT_BOARD_POLL_MS = 2_000
const READ_TIMEOUT_MS = 10_000

/** The bot's board while `active`; null for a bot without one, or a host that knows no boards. */
export function useBotBoard(bot: BotRef | null, active: boolean): BotBoardView | null {
  const hostId = bot?.hostId ?? null
  const botId = bot?.id ?? null
  const key = hostId !== null && botId !== null ? botRefKey({ hostId, id: botId }) : null
  const [held, setHeld] = useState<{ key: string; view: BotBoardView | null } | null>(null)

  useEffect(() => {
    if (!active || hostId === null || botId === null || key === null) {
      return
    }
    let live = true
    let reading = false
    let revision: string | undefined
    const read = (): void => {
      if (reading) {
        return
      }
      reading = true
      callBotRpc<BotBoardReadResult>(
        { hostId },
        'bots.board.read',
        { botId, ...(revision ? { knownRevision: revision } : {}) },
        { timeoutMs: READ_TIMEOUT_MS }
      )
        .then((result) => {
          if (!live) {
            return
          }
          if (!result?.board) {
            revision = undefined
            setHeld({ key, view: null })
          } else if (!('unchanged' in result)) {
            revision = result.document?.revision
            setHeld({ key, view: { document: result.document } })
          }
        })
        // Why keep what shows: a lost contact or an older host says nothing about the board.
        .catch(() => {})
        .finally(() => {
          reading = false
        })
    }
    read()
    const stop = installWindowVisibilityInterval({ run: read, intervalMs: BOT_BOARD_POLL_MS })
    return () => {
      live = false
      stop()
    }
  }, [active, botId, hostId, key])

  return held !== null && held.key === key ? held.view : null
}
