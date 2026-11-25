import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BOT_CHAT_SEARCH_DEBOUNCE_MS } from '../../../../shared/bots/use-bot-chat-search'
import type { Bot } from '../../../../shared/bot-types'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import {
  ECHOL_SEARCH_MIN_QUERY,
  groupEcholSearchHits,
  type EcholSearchGroup,
  type EcholSearchHit
} from './echol-alerts-search-match'
import { searchEcholRooms } from './echol-alerts-search-source'

type Answer = { query: string; attempt: number; result: EcholSearchHit[] | 'failed' }

export type EcholAlertsSearch = {
  groups: EcholSearchGroup[]
  /** The rooms are being asked; channel names already show. */
  pending: boolean
  failed: boolean
  retry: () => void
}

/** Channel names match at once; room posts once typing pauses. Null below the minimum query. */
export function useEcholAlertsSearch(
  channels: readonly EcholChannelSummary[],
  bots: readonly Bot[],
  query: string
): EcholAlertsSearch | null {
  const trimmed = query.trim()
  const searchable = trimmed.length >= ECHOL_SEARCH_MIN_QUERY
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  // The search reads the newest lists, but asks again only when a room changes, not on every push.
  const latest = useRef({ channels, bots })
  useEffect(() => {
    latest.current = { channels, bots }
  }, [channels, bots])
  const roomsKey = channels
    .map((channel) => `${channel.id}:${channel.group.revision}:${channel.latest?.at ?? 0}`)
    .join('\n')

  useEffect(() => {
    if (!searchable) {
      return
    }
    let current = true
    const timer = setTimeout(() => {
      const { channels: listed, bots: known } = latest.current
      searchEcholRooms(
        listed.map((channel) => channel.group),
        known,
        trimmed
      )
        .catch(() => 'failed' as const)
        .then((result) => {
          if (current) {
            setAnswer({ query: trimmed, attempt, result })
          }
        })
    }, BOT_CHAT_SEARCH_DEBOUNCE_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [searchable, trimmed, attempt, roomsKey])

  return useMemo(() => {
    if (!searchable) {
      return null
    }
    const pending = answer?.query !== trimmed || answer.attempt !== attempt
    const failed = !pending && answer?.result === 'failed'
    const hits = !pending && Array.isArray(answer?.result) ? answer.result : []
    return {
      groups: groupEcholSearchHits(channels, hits, trimmed),
      pending,
      failed,
      retry
    }
  }, [searchable, trimmed, answer, attempt, channels, retry])
}
