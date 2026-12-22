import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore
} from 'react'
import { botRefKey, callBotRpc, type BotRef } from '@/lib/bot-hosts'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { BotBoardDocument, BotBoardReadResult } from '../../../../../shared/bots/bot-board'

/** A board to show: its page, or null until the bot writes one. */
export type BotBoardView = { document: BotBoardDocument | null }

/** What its host last said: not yet, no board, a board, or a first read that failed. */
export type BotBoardState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'board'; view: BotBoardView }
  | { status: 'failed' }

// The page is the bot's file: its host is asked again this often while something shows it.
const BOT_BOARD_POLL_MS = 2_000
// Why slower when absent: bots without a board.html should not poll every 2s across every channel.
const BOT_BOARD_ABSENT_POLL_MS = 30_000
const BOT_BOARD_EVICT_MS = 30_000
const READ_TIMEOUT_MS = 10_000
const LOADING: BotBoardState = { status: 'loading' }
const NONE: BotBoardState = { status: 'none' }
const FAILED: BotBoardState = { status: 'failed' }

type BoardRead = {
  bot: BotRef
  state: BotBoardState
  revision: string | undefined
  holders: number
  stop: (() => void) | null
  evictTimer: ReturnType<typeof setTimeout> | null
  lastAttemptAt: number
  reading: boolean
}

// One read per bot however many views show it (its chat, an Echol canvas, the canvas tab's check).
const reads = new Map<string, BoardRead>()
const listeners = new Set<() => void>()
let version = 0

function changed(read: BoardRead, state: BotBoardState): void {
  if (read.state === state) {
    return
  }
  read.state = state
  version += 1
  for (const listener of listeners) {
    listener()
  }
}

function readOnce(read: BoardRead, force = false): void {
  if (read.reading) {
    return
  }
  const now = Date.now()
  if (
    !force &&
    read.state.status === 'none' &&
    now - read.lastAttemptAt < BOT_BOARD_ABSENT_POLL_MS
  ) {
    return
  }
  read.reading = true
  read.lastAttemptAt = now
  callBotRpc<BotBoardReadResult>(
    { hostId: read.bot.hostId },
    'bots.board.read',
    { botId: read.bot.id, ...(read.revision ? { knownRevision: read.revision } : {}) },
    { timeoutMs: READ_TIMEOUT_MS }
  )
    .then((result) => {
      if (!result?.board) {
        read.revision = undefined
        changed(read, NONE)
      } else if (!('unchanged' in result)) {
        read.revision = result.document?.revision
        changed(read, { status: 'board', view: { document: result.document } })
      }
    })
    // Why keep what shows: a lost contact or an older host says nothing about the board.
    .catch(() => {
      if (read.state.status === 'loading') {
        changed(read, FAILED)
      }
    })
    .finally(() => {
      read.reading = false
    })
}

function holdBotBoard(bot: BotRef): () => void {
  const key = botRefKey(bot)
  let read = reads.get(key)
  if (!read) {
    read = {
      bot,
      state: LOADING,
      revision: undefined,
      holders: 0,
      stop: null,
      evictTimer: null,
      lastAttemptAt: 0,
      reading: false
    }
    reads.set(key, read)
  }
  const held = read
  if (held.evictTimer) {
    clearTimeout(held.evictTimer)
    held.evictTimer = null
  }
  held.holders += 1
  if (held.holders === 1) {
    readOnce(held, true)
    held.stop = installWindowVisibilityInterval({
      run: () => readOnce(held),
      intervalMs: BOT_BOARD_POLL_MS
    })
  }
  return () => {
    held.holders -= 1
    if (held.holders === 0) {
      held.stop?.()
      held.stop = null
      // Why evict: cached boards can hold up to ~8 MiB of inlined base64 images per bot.
      held.evictTimer = setTimeout(() => {
        held.evictTimer = null
        if (held.holders === 0) {
          reads.delete(key)
        }
      }, BOT_BOARD_EVICT_MS)
    }
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Each bot's board while `active`, by `botRefKey`; a bot held for the first time starts `loading`. */
export function useBotBoards(
  bots: readonly BotRef[],
  active: boolean
): ReadonlyMap<string, BotBoardState> {
  const keys = bots.map(botRefKey).join('\n')
  // Why by `keys`: a new array of the same bots must not restart their reads.
  const botsRef = useRef(bots)
  useLayoutEffect(() => {
    botsRef.current = bots
  })
  useEffect(() => {
    if (!active) {
      return
    }
    const releases = botsRef.current.map(holdBotBoard)
    return () => {
      for (const release of releases) {
        release()
      }
    }
  }, [active, keys])
  // Rebuilt only when the store's version or the bots change, as a snapshot must be.
  const snapshot = useRef<{ at: number; keys: string; states: ReadonlyMap<string, BotBoardState> }>(
    null
  )
  const readStates = useCallback((): ReadonlyMap<string, BotBoardState> => {
    const held = snapshot.current
    if (held?.at === version && held.keys === keys) {
      return held.states
    }
    const keyList = keys ? keys.split('\n') : []
    if (held && held.keys === keys && held.states.size === keyList.length) {
      let unchanged = true
      for (const key of keyList) {
        if (held.states.get(key) !== (reads.get(key)?.state ?? LOADING)) {
          unchanged = false
          break
        }
      }
      if (unchanged) {
        snapshot.current = { at: version, keys, states: held.states }
        return held.states
      }
    }
    const states = new Map<string, BotBoardState>()
    for (const key of keyList) {
      states.set(key, reads.get(key)?.state ?? LOADING)
    }
    snapshot.current = { at: version, keys, states }
    return states
  }, [keys])
  return useSyncExternalStore(subscribe, readStates, readStates)
}

/** The bot's board while `active`; null for a bot without one, or a host that knows no boards. */
export function useBotBoard(bot: BotRef | null, active: boolean): BotBoardView | null {
  const hostId = bot?.hostId ?? null
  const botId = bot?.id ?? null
  const held = useMemo(
    () => (hostId !== null && botId !== null ? [{ hostId, id: botId }] : []),
    [hostId, botId]
  )
  const state = useBotBoards(held, active).values().next().value
  return active && state?.status === 'board' ? state.view : null
}
