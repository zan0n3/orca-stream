// Echol's search over its channels, kept pure: names, and the words of each room's loaded posts.
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'

/** Characters of context a snippet keeps on each side of the match. */
export const ECHOL_SEARCH_SNIPPET_CONTEXT = 48
/** Message hits listed under one channel at most. */
export const ECHOL_SEARCH_HITS_PER_CHANNEL = 5
/** Message hits listed in all at most. */
export const ECHOL_SEARCH_HITS_MAX = 40
/** Shorter queries match too much to be worth asking every room for. */
export const ECHOL_SEARCH_MIN_QUERY = 2

export type EcholSearchHit = {
  channelId: string
  threadId: string | null
  /** Unique within the channel; the same words found twice keep one row. */
  key: string
  /** Null for the owner. */
  authorName: string | null
  /** The matched words wrapped in `[[` `]]`, as session search snippets are. */
  snippet: string
  at: number | null
}

export type EcholSearchChannel = { id: string; name: string }

export type EcholSearchGroup = {
  channel: EcholSearchChannel
  nameMatched: boolean
  hits: EcholSearchHit[]
}

function needleOf(query: string): string {
  return query.trim().toLocaleLowerCase()
}

/** The words around the first match, marked; null when the text doesn't hold the query. Text that
 *  already holds the markers loses one bracket so it can't fake a highlight. */
export function echolSearchSnippet(
  text: string,
  query: string,
  context = ECHOL_SEARCH_SNIPPET_CONTEXT
): string | null {
  const needle = needleOf(query)
  if (!needle) {
    return null
  }
  const flat = text.replace(/\s+/g, ' ').trim().replace(/\[\[/g, '[').replace(/\]\]/g, ']')
  // Lowercasing can change length for a few scripts; search the lowered copy only when it can't.
  const lowered = flat.toLocaleLowerCase()
  const at = lowered.length === flat.length ? lowered.indexOf(needle) : -1
  if (at === -1) {
    return null
  }
  const end = at + needle.length
  const start = Math.max(0, at - context)
  const stop = Math.min(flat.length, end + context)
  return [
    start > 0 ? '…' : '',
    flat.slice(start, at),
    `[[${flat.slice(at, end)}]]`,
    flat.slice(end, stop),
    stop < flat.length ? '…' : ''
  ].join('')
}

/** Every searchable line one room post carries: its own words, and its saved answers. */
function messageLines(
  message: BotGroupMessage
): { key: string; authorName: string | null; text: string }[] {
  return [
    {
      key: message.id,
      authorName: message.author.kind === 'bot' ? message.author.name : null,
      text: message.text
    },
    ...message.turns.flatMap((turn) =>
      turn.answer ? [{ key: turn.operationId, authorName: turn.botName, text: turn.answer }] : []
    ),
    ...(message.remoteAsks ?? []).flatMap((ask) =>
      ask.reply?.kind === 'answer'
        ? [{ key: `${message.id}:${ask.requestId}`, authorName: ask.name, text: ask.reply.text }]
        : []
    )
  ]
}

/** One room's posts that hold the query, newest first. */
export function matchEcholRoomMessages(
  channelId: string,
  threadId: string | null,
  messages: readonly BotGroupMessage[],
  query: string
): EcholSearchHit[] {
  return messages.toReversed().flatMap((message) =>
    messageLines(message).flatMap((line) => {
      const snippet = echolSearchSnippet(line.text, query)
      return snippet
        ? [
            {
              channelId,
              threadId,
              key: line.key,
              authorName: line.authorName,
              snippet,
              at: message.createdAt
            }
          ]
        : []
    })
  )
}

/** Hits grouped under their channels: channels whose name matches first, then the rest in list
 *  order. Each channel lists a few hits; the whole list stops at the cap. */
export function groupEcholSearchHits(
  channels: readonly EcholSearchChannel[],
  hits: readonly EcholSearchHit[],
  query: string
): EcholSearchGroup[] {
  const needle = needleOf(query)
  if (!needle) {
    return []
  }
  const byChannel = new Map<string, EcholSearchHit[]>()
  for (const hit of hits) {
    const rows = byChannel.get(hit.channelId) ?? []
    if (
      rows.length < ECHOL_SEARCH_HITS_PER_CHANNEL &&
      !rows.some((row) => row.key === hit.key || row.snippet === hit.snippet)
    ) {
      rows.push(hit)
    }
    byChannel.set(hit.channelId, rows)
  }
  const groups = channels.flatMap((channel) => {
    const nameMatched = channel.name.toLocaleLowerCase().includes(needle)
    const rows = byChannel.get(channel.id) ?? []
    return nameMatched || rows.length > 0 ? [{ channel, nameMatched, hits: rows }] : []
  })
  let budget = ECHOL_SEARCH_HITS_MAX
  return groups
    .toSorted((left, right) => Number(right.nameMatched) - Number(left.nameMatched))
    .map((group) => {
      const kept = group.hits.slice(0, Math.max(0, budget))
      budget -= kept.length
      return { ...group, hits: kept }
    })
    .filter((group) => group.nameMatched || group.hits.length > 0)
}
