import type { TwitchChatMessage } from '../../../../shared/twitch-chat-types'
import type { YouTubeChatMessage } from '../../../../shared/youtube-live-chat'

export type ChatFeedEntry =
  | { platform: 'twitch'; key: string; message: TwitchChatMessage }
  | { platform: 'youtube'; key: string; message: YouTubeChatMessage }

/** One time-ordered feed of both platforms; keys are prefixed so ids from the two never collide. */
export function mergeChatFeed(
  twitch: readonly TwitchChatMessage[],
  youtube: readonly YouTubeChatMessage[]
): ChatFeedEntry[] {
  const entries: ChatFeedEntry[] = [
    ...twitch.map((message) => ({ platform: 'twitch' as const, key: `tw:${message.id}`, message })),
    ...youtube.map((message) => ({
      platform: 'youtube' as const,
      key: `yt:${message.id}`,
      message
    }))
  ]
  if (youtube.length === 0) {
    return entries
  }
  // Why stable sort: equal timestamps keep each platform's own order.
  return entries.sort((a, b) => a.message.sentAt - b.message.sentAt)
}
