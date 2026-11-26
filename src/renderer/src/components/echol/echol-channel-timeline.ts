import type {
  BotGroupMessage,
  BotGroupRemoteAsk,
  BotGroupTurn
} from '../../../../shared/bots/bot-group'

/** A finished turn's words and when it finished, drawn as one chat line. */
export type EcholChannelSettledReply = { text: string; at: number }

export type EcholChannelTimelineRow =
  | { kind: 'day'; key: string; at: number }
  | { kind: 'post'; key: string; message: BotGroupMessage; at: number; continued: boolean }
  | { kind: 'peer'; key: string; message: BotGroupMessage }
  | {
      kind: 'reply'
      key: string
      turn: BotGroupTurn
      reply: EcholChannelSettledReply
      continued: boolean
    }
  | { kind: 'turn'; key: string; turn: BotGroupTurn }
  | { kind: 'remote'; key: string; ask: BotGroupRemoteAsk }
  | { kind: 'new'; key: string }

/** Lines by one author closer together than this share one header. */
const GROUP_WINDOW_MS = 5 * 60_000

function dayOf(at: number): string {
  const date = new Date(at)
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

/** A room in reading order as chat lines: a day rule where the day changes, and consecutive lines
 *  of one author under one header. Live, failed or wordless turns draw their own turn card. */
export function echolChannelTimeline(
  messages: readonly BotGroupMessage[],
  settledReply: (turn: BotGroupTurn, message: BotGroupMessage) => EcholChannelSettledReply | null
): EcholChannelTimelineRow[] {
  const rows: EcholChannelTimelineRow[] = []
  let day: string | null = null
  let last: { author: string; at: number } | null = null
  const continues = (author: string, at: number): boolean => {
    const joined =
      last !== null &&
      last.author === author &&
      at - last.at < GROUP_WINDOW_MS &&
      dayOf(last.at) === dayOf(at)
    last = { author, at }
    return joined
  }
  for (const message of messages) {
    const messageDay = dayOf(message.createdAt)
    if (messageDay !== day) {
      day = messageDay
      last = null
      rows.push({ kind: 'day', key: `day:${messageDay}`, at: message.createdAt })
    }
    if (message.author.kind === 'owner') {
      rows.push({
        kind: 'post',
        key: message.id,
        message,
        at: message.createdAt,
        continued: continues('owner', message.createdAt)
      })
    } else {
      rows.push({ kind: 'peer', key: message.id, message })
      last = null
    }
    for (const turn of message.turns) {
      const reply = settledReply(turn, message)
      if (reply) {
        rows.push({
          kind: 'reply',
          key: turn.operationId,
          turn,
          reply,
          continued: continues(`bot:${turn.botId}`, reply.at)
        })
      } else {
        rows.push({ kind: 'turn', key: turn.operationId, turn })
        last = null
      }
    }
    for (const ask of message.remoteAsks ?? []) {
      rows.push({ kind: 'remote', key: ask.requestId, ask })
      last = null
    }
  }
  return rows
}

/** The newest moment a room's lines show: its last post or the last reply to finish. */
export function echolChannelLatestAt(rows: readonly EcholChannelTimelineRow[]): number | null {
  let latest: number | null = null
  for (const row of rows) {
    const at = row.kind === 'post' ? row.at : row.kind === 'reply' ? row.reply.at : null
    if (at !== null && (latest === null || at > latest)) {
      latest = at
    }
  }
  return latest
}

/** Puts the "New" line before the first bot line newer than `lastReadAt` (the owner's own lines are
 *  never news). The line after it starts its own header, as after any divider. */
export function echolChannelWithNewLine(
  rows: readonly EcholChannelTimelineRow[],
  lastReadAt: number | null
): readonly EcholChannelTimelineRow[] {
  if (lastReadAt === null) {
    return rows
  }
  const index = rows.findIndex((row) =>
    row.kind === 'reply'
      ? row.reply.at > lastReadAt
      : row.kind === 'peer' && row.message.createdAt > lastReadAt
  )
  if (index === -1) {
    return rows
  }
  const first = rows[index]
  return [
    ...rows.slice(0, index),
    { kind: 'new', key: 'echol-new-line' },
    first.kind === 'reply' ? { ...first, continued: false } : first,
    ...rows.slice(index + 1)
  ]
}

export type EcholChannelDaySection = {
  key: string
  /** The day's first moment shown, or null for lines before any day rule. */
  at: number | null
  rows: EcholChannelTimelineRow[]
}

/** Splits lines at their day rules, so each day's label can stick while its lines scroll by. */
export function echolChannelDaySections(
  rows: readonly EcholChannelTimelineRow[]
): EcholChannelDaySection[] {
  const sections: EcholChannelDaySection[] = []
  for (const row of rows) {
    if (row.kind === 'day') {
      sections.push({ key: row.key, at: row.at, rows: [] })
      continue
    }
    const current = sections.at(-1)
    if (current) {
      current.rows.push(row)
    } else {
      sections.push({ key: 'echol-day-none', at: null, rows: [row] })
    }
  }
  return sections
}
