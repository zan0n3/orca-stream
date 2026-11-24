// Why no Data API: there is no API key or OAuth client, so the live video is found on the channel's
// /live page and chat runs in YouTube's own signed-in popout (which also gives the owner mod tools).

/** The streamer's channel, whose /live page names the current broadcast. */
export const DEFAULT_YOUTUBE_CHAT_CHANNEL_ID = 'UCEfDpoGbROPeTa5oRBMd7dw'

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'studio.youtube.com'
])
const MAX_AUTHOR_LENGTH = 100
const MAX_TEXT_LENGTH = 500
const MAX_NOTICE_LENGTH = 200
const MAX_SCRAPED_MESSAGES = 300
// Why: control characters and bidi overrides can spoof or garble names/text on the stream overlay.
// oxlint-disable-next-line no-control-regex -- matching control characters is the point.
const UNSAFE_CHARACTERS = /[\u0000-\u001F\u007F-\u009F‎‏‪-‮⁦-⁩]/g

export type YouTubeChatAuthorType = 'owner' | 'moderator' | 'member' | 'viewer'

/** A message as read from the popout page; every field is untrusted until sanitized. */
export type ScrapedYouTubeChatMessage = {
  id: string
  author: string
  text: string
  authorType: YouTubeChatAuthorType
  deleted: boolean
  /** Super Chat amount as shown ("€5.00"), or null for ordinary messages. */
  paidAmount: string | null
}

export type YouTubeChatMessage = Omit<ScrapedYouTubeChatMessage, 'deleted'> & {
  /** When Orca first saw it; YouTube's own timestamp is only a localized clock string. */
  sentAt: number
}

export type YouTubeChatPageStatus = {
  /** The chat list rendered (false: chat disabled, video not live, or still loading). */
  chatPresent: boolean
  /** The message box is usable, i.e. the session is signed in and allowed to chat. */
  canSend: boolean
  /** Page text shown when there is no chat list (e.g. "Chat is disabled"); untrusted. */
  notice: string | null
}

export type YouTubeLiveLookup =
  | { state: 'live' | 'upcoming'; videoId: string }
  | { state: 'offline' }

export type YouTubeChatStatus = 'checking' | 'offline' | 'live' | 'upcoming' | 'error'

export type YouTubeChatState = {
  status: YouTubeChatStatus
  videoId: string | null
  /** 'manual' while a video id override is set in settings. */
  source: 'auto' | 'manual'
  channelId: string
  checkedAt: number | null
  error: string | null
  page: YouTubeChatPageStatus | null
}

/** Accepts a bare id, watch/live/embed/shorts/live_chat URLs and youtu.be links. */
export function parseYouTubeVideoId(input: unknown): string | null {
  if (typeof input !== 'string') {
    return null
  }
  const value = input.trim()
  if (VIDEO_ID_PATTERN.test(value)) {
    return value
  }
  let url: URL
  try {
    url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null
  }
  const host = url.hostname.toLowerCase()
  const segments = url.pathname.split('/').filter(Boolean)
  let candidate: string | null = null
  if (host === 'youtu.be') {
    candidate = segments[0] ?? null
  } else if (YOUTUBE_HOSTS.has(host)) {
    candidate =
      url.searchParams.get('v') ??
      (['live', 'embed', 'shorts', 'video'].includes(segments[0] ?? '')
        ? (segments[1] ?? null)
        : null)
  }
  return candidate && VIDEO_ID_PATTERN.test(candidate) ? candidate : null
}

export function buildYouTubeChannelLiveUrl(channelId: string): string {
  return `https://www.youtube.com/channel/${encodeURIComponent(channelId)}/live`
}

export function buildYouTubePopoutChatUrl(videoId: string): string {
  return `https://www.youtube.com/live_chat?is_popout=1&v=${encodeURIComponent(videoId)}`
}

/** True for the popout chat pages the embedded view may show; everything else is blocked. */
export function isYouTubePopoutChatUrl(input: string): boolean {
  try {
    const url = new URL(input)
    return (
      url.protocol === 'https:' &&
      url.hostname === 'www.youtube.com' &&
      (url.pathname === '/live_chat' || url.pathname === '/live_chat_replay')
    )
  } catch {
    return false
  }
}

/**
 * Reads the channel's /live page: while a broadcast is live or scheduled, its canonical link is the
 * broadcast's watch URL; otherwise it is the channel page.
 */
export function parseYouTubeChannelLivePage(html: string): YouTubeLiveLookup {
  let videoId: string | null = null
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel=["']?canonical\b/i.test(tag)) {
      continue
    }
    const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1]
    const match = href
      ? /^https:\/\/(?:www\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/.exec(href)
      : null
    if (match) {
      videoId = match[1]
      break
    }
  }
  if (!videoId) {
    return { state: 'offline' }
  }
  if (/"isUpcoming"\s*:\s*true/.test(html)) {
    return { state: 'upcoming', videoId }
  }
  if (/"isLiveNow"\s*:\s*true/.test(html) || /"isLive"\s*:\s*true/.test(html)) {
    return { state: 'live', videoId }
  }
  // Why: a canonical watch link without live flags is a finished broadcast, not one to chat in.
  return { state: 'offline' }
}

export function cleanYouTubeChatText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') {
    return ''
  }
  return value.replace(UNSAFE_CHARACTERS, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

function sanitizeAuthorType(value: unknown): YouTubeChatAuthorType {
  return value === 'owner' || value === 'moderator' || value === 'member' ? value : 'viewer'
}

function sanitizeScrapedMessage(raw: unknown): ScrapedYouTubeChatMessage | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }
  const record: Record<string, unknown> = { ...raw }
  const id = typeof record.id === 'string' ? record.id : ''
  if (!/^[A-Za-z0-9_\-.:%=]{1,200}$/.test(id)) {
    return null
  }
  const author = cleanYouTubeChatText(record.author, MAX_AUTHOR_LENGTH)
  const text = cleanYouTubeChatText(record.text, MAX_TEXT_LENGTH)
  const paidAmount = cleanYouTubeChatText(record.paidAmount, 40) || null
  if (!author || (!text && !paidAmount)) {
    return null
  }
  return {
    id,
    author,
    text,
    authorType: sanitizeAuthorType(record.authorType),
    deleted: record.deleted === true,
    paidAmount
  }
}

/** Validates what the popout page returned; anything malformed is dropped, never trusted. */
export function sanitizeYouTubeChatScrape(raw: unknown): {
  page: YouTubeChatPageStatus
  messages: ScrapedYouTubeChatMessage[]
} {
  const record: Record<string, unknown> = typeof raw === 'object' && raw !== null ? { ...raw } : {}
  const list = Array.isArray(record.messages) ? record.messages.slice(-MAX_SCRAPED_MESSAGES) : []
  const seen = new Set<string>()
  const messages: ScrapedYouTubeChatMessage[] = []
  for (const item of list) {
    const message = sanitizeScrapedMessage(item)
    if (message && !seen.has(message.id)) {
      seen.add(message.id)
      messages.push(message)
    }
  }
  return {
    page: {
      chatPresent: record.chatPresent === true,
      canSend: record.canSend === true,
      notice: cleanYouTubeChatText(record.notice, MAX_NOTICE_LENGTH) || null
    },
    messages
  }
}

/**
 * Folds one page read into the kept feed. The page only holds the newest ~250 messages, so a kept
 * message missing from the page counts as removed (mod delete, hidden user) only when an older kept
 * message is still on the page; messages that merely scrolled out are kept.
 */
export function reconcileYouTubeChatMessages(
  previous: readonly YouTubeChatMessage[],
  scraped: readonly ScrapedYouTubeChatMessage[],
  now: number,
  limit: number
): { messages: YouTubeChatMessage[]; changed: boolean } {
  const onPage = new Map(scraped.map((message) => [message.id, message]))
  const anchor = previous.findIndex((message) => onPage.has(message.id))
  const kept =
    anchor === -1
      ? [...previous]
      : [
          ...previous.slice(0, anchor),
          ...previous.slice(anchor).filter((message) => {
            const current = onPage.get(message.id)
            return current !== undefined && !current.deleted
          })
        ]
  const known = new Set(previous.map((message) => message.id))
  const added: YouTubeChatMessage[] = []
  for (const message of scraped) {
    if (!message.deleted && !known.has(message.id)) {
      added.push({
        id: message.id,
        author: message.author,
        text: message.text,
        authorType: message.authorType,
        paidAmount: message.paidAmount,
        sentAt: now
      })
    }
  }
  const next = [...kept, ...added].slice(-limit)
  const changed =
    next.length !== previous.length || next.some((message, index) => message !== previous[index])
  return { messages: changed ? next : [...previous], changed }
}
