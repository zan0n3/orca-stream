import type { TwitchStreamStats } from '../../shared/twitch-chat-types'
import {
  getTwitchChatters,
  getTwitchFollowerCount,
  getTwitchLiveStream,
  type TwitchFetch
} from './twitch-api'
import type { TwitchChatSender } from './twitch-chat-sender'

/** Null when signed out or no channel is set; throws when Twitch cannot be read. */
export async function fetchTwitchStreamStats(
  fetch: TwitchFetch,
  sender: TwitchChatSender,
  now: () => number = Date.now
): Promise<TwitchStreamStats | null> {
  if (!sender.hasChannelAccess()) {
    return null
  }
  return sender.withChannel(async ({ auth, channel, broadcasterId }) => {
    const helix = { clientId: auth.clientId, accessToken: auth.accessToken }
    // Why settled: followers/chatters need moderator rights on someone else's channel; still show the rest.
    const [stream, followers, chatters] = await Promise.allSettled([
      getTwitchLiveStream(fetch, helix, broadcasterId),
      getTwitchFollowerCount(fetch, helix, broadcasterId),
      getTwitchChatters(fetch, helix, broadcasterId, auth.userId)
    ])
    if (stream.status === 'rejected') {
      throw stream.reason
    }
    const live = stream.value
    const chatterList = chatters.status === 'fulfilled' ? chatters.value : null
    return {
      channel,
      live: live !== null,
      viewerCount: live?.viewerCount ?? null,
      startedAt: live?.startedAt ?? null,
      title: live?.title ?? null,
      category: live?.category ?? null,
      followerCount: followers.status === 'fulfilled' ? followers.value : null,
      chatterCount: chatterList?.total ?? null,
      chatters: chatterList?.logins ?? null,
      updatedAt: now()
    }
  })
}
