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
