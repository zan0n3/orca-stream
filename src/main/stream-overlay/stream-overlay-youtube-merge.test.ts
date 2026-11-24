import { describe, expect, it } from 'vitest'
import type { StreamOverlayChatMessage } from '../../shared/stream-overlay'
import type { YouTubeChatMessage } from '../../shared/youtube-live-chat'
import { mergeYouTubeIntoChatPayload } from './stream-overlay-youtube-merge'

const twitch = (id: string): StreamOverlayChatMessage => ({
  id,
  name: `tw-${id}`,
  text: id,
  isAction: false,
  color: null
})
const youtube = (
  id: string,
  sentAt: number,
  extra: Partial<YouTubeChatMessage> = {}
): YouTubeChatMessage => ({
  id,
  author: `yt-${id}`,
  text: id,
  authorType: 'viewer',
  paidAmount: null,
  sentAt,
  ...extra
})

describe('mergeYouTubeIntoChatPayload', () => {
  const payload = {
    channel: 'streamer',
    status: 'connected',
    messages: [twitch('t1'), twitch('t2')]
  }
  const sentAt = [
    { id: 't1', sentAt: 10 },
    { id: 't2', sentAt: 30 }
  ]

  it('leaves a Twitch-only payload untouched', () => {
    expect(mergeYouTubeIntoChatPayload(payload, sentAt, [], 50)).toBe(payload)
  })

  it('interleaves both platforms by time and marks each message', () => {
    const merged = mergeYouTubeIntoChatPayload(payload, sentAt, [youtube('y1', 20)], 50)
    expect(merged.channel).toBe('streamer')
    expect(merged.messages.map((m) => [m.id, m.platform])).toEqual([
      ['t1', 'twitch'],
      ['yt:y1', 'youtube'],
      ['t2', 'twitch']
    ])
  })

  it('keeps the newest messages within the limit', () => {
    const merged = mergeYouTubeIntoChatPayload(payload, sentAt, [youtube('y1', 40)], 2)
    expect(merged.messages.map((m) => m.id)).toEqual(['t2', 'yt:y1'])
  })

  it('shows Super Chat amounts and role colors', () => {
    const [message] = mergeYouTubeIntoChatPayload(
      { messages: [] },
      [],
      [youtube('y1', 1, { paidAmount: '€5.00', text: 'thanks', authorType: 'moderator' })],
      50
    ).messages
    expect(message).toMatchObject({
      name: 'yt-y1',
      text: '[€5.00] thanks',
      color: '#5e84f1',
      isAction: false
    })
  })
})
