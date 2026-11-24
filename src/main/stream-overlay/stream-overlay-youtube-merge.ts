import type { StreamOverlayChatMessage } from '../../shared/stream-overlay'
import type { YouTubeChatAuthorType, YouTubeChatMessage } from '../../shared/youtube-live-chat'

type ChatPayload = { messages: StreamOverlayChatMessage[] }

const AUTHOR_COLORS: Record<YouTubeChatAuthorType, string | null> = {
  owner: '#ffd600',
  moderator: '#5e84f1',
  member: '#2ba640',
  viewer: null
}

export function toYouTubeOverlayMessage(message: YouTubeChatMessage): StreamOverlayChatMessage {
  return {
    // Why the prefix: Twitch and YouTube ids live in different spaces and must never collide.
    id: `yt:${message.id}`,
    name: message.author,
    text: message.paidAmount
      ? `[${message.paidAmount}]${message.text ? ` ${message.text}` : ''}`
      : message.text,
    isAction: false,
    color: AUTHOR_COLORS[message.authorType],
    platform: 'youtube'
  }
}

/** Interleaves YouTube messages into the Twitch chat payload by time, keeping the newest `limit`. */
export function mergeYouTubeIntoChatPayload<T extends ChatPayload>(
  payload: T,
  twitchSentAt: readonly { id: string; sentAt: number }[],
  youtube: readonly YouTubeChatMessage[],
  limit: number
): T {
  if (youtube.length === 0) {
    return payload
  }
  const sentAtById = new Map(twitchSentAt.map((message) => [message.id, message.sentAt]))
  const timed = [
    ...payload.messages.map((message) => ({
      sentAt: sentAtById.get(message.id) ?? 0,
      message: { ...message, platform: message.platform ?? ('twitch' as const) }
    })),
    ...youtube.map((message) => ({
      sentAt: message.sentAt,
      message: toYouTubeOverlayMessage(message)
    }))
  ]
  // Why stable sort: equal timestamps keep each platform's own order.
  timed.sort((a, b) => a.sentAt - b.sentAt)
  return { ...payload, messages: timed.slice(-limit).map((entry) => entry.message) }
}
