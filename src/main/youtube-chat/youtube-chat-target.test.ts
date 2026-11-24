import { describe, expect, it } from 'vitest'
import { nextYouTubeChatTarget } from './youtube-chat-target'

const VIDEO = 'dQw4w9WgXcQ'

describe('nextYouTubeChatTarget', () => {
  it('shows a found broadcast', () => {
    expect(
      nextYouTubeChatTarget({ status: 'checking', videoId: null }, 3, {
        state: 'live',
        videoId: VIDEO
      })
    ).toEqual({ state: { status: 'live', videoId: VIDEO, error: null }, offlineStreak: 0 })
  })

  it('needs two offline reads before dropping a shown broadcast', () => {
    const live = { status: 'live' as const, videoId: VIDEO }
    const first = nextYouTubeChatTarget(live, 0, { state: 'offline' })
    expect(first.state.videoId).toBe(VIDEO)
    const second = nextYouTubeChatTarget(live, first.offlineStreak, { state: 'offline' })
    expect(second.state).toEqual({ status: 'offline', videoId: null, error: null })
  })

  it('keeps a shown broadcast through lookup errors', () => {
    const result = nextYouTubeChatTarget(
      { status: 'live', videoId: VIDEO },
      0,
      new Error('timeout')
    )
    expect(result.state).toEqual({ status: 'live', videoId: VIDEO, error: 'timeout' })
  })

  it('reports an error when nothing is shown', () => {
    const result = nextYouTubeChatTarget(
      { status: 'checking', videoId: null },
      0,
      new Error('timeout')
    )
    expect(result.state).toEqual({ status: 'error', videoId: null, error: 'timeout' })
  })
})
