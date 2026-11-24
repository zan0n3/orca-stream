import type { YouTubeChatState, YouTubeLiveLookup } from '../../shared/youtube-live-chat'

// Why 2: one odd /live page mid-stream must not tear down the chat the streamer is moderating.
const OFFLINE_READS_BEFORE_DROP = 2

type YouTubeChatTarget = {
  state: Pick<YouTubeChatState, 'status' | 'videoId' | 'error'>
  offlineStreak: number
}

/** Next broadcast to show after a /live lookup; errors never drop a broadcast already shown. */
export function nextYouTubeChatTarget(
  current: Pick<YouTubeChatState, 'status' | 'videoId'>,
  offlineStreak: number,
  lookup: YouTubeLiveLookup | Error
): YouTubeChatTarget {
  if (lookup instanceof Error) {
    return {
      state: {
        status: current.videoId ? current.status : 'error',
        videoId: current.videoId,
        error: lookup.message
      },
      offlineStreak
    }
  }
  if (lookup.state !== 'offline') {
    return {
      state: { status: lookup.state, videoId: lookup.videoId, error: null },
      offlineStreak: 0
    }
  }
  const streak = offlineStreak + 1
  if (current.videoId && streak < OFFLINE_READS_BEFORE_DROP) {
    return {
      state: { status: current.status, videoId: current.videoId, error: null },
      offlineStreak: streak
    }
  }
  return { state: { status: 'offline', videoId: null, error: null }, offlineStreak: streak }
}
