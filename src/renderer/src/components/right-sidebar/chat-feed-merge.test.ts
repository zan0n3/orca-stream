import { describe, expect, it } from 'vitest'
import type { TwitchChatMessage } from '../../../../shared/twitch-chat-types'
import type { YouTubeChatMessage } from '../../../../shared/youtube-live-chat'
import { mergeChatFeed } from './chat-feed-merge'

const twitch = (id: string, sentAt: number): TwitchChatMessage => ({
  id,
  login: id,
  displayName: id,
  text: id,
  isAction: false,
  sentAt,
  color: null
})
const youtube = (id: string, sentAt: number): YouTubeChatMessage => ({
  id,
  author: id,
  text: id,
  authorType: 'viewer',
  paidAmount: null,
  sentAt
})

describe('mergeChatFeed', () => {
  it('keeps a Twitch-only feed in order', () => {
    expect(mergeChatFeed([twitch('b', 2), twitch('a', 1)], []).map((e) => e.key)).toEqual([
      'tw:b',
      'tw:a'
    ])
  })

  it('interleaves platforms by time with distinct keys', () => {
    const feed = mergeChatFeed([twitch('x', 1), twitch('z', 3)], [youtube('x', 2)])
    expect(feed.map((e) => [e.key, e.platform])).toEqual([
      ['tw:x', 'twitch'],
      ['yt:x', 'youtube'],
      ['tw:z', 'twitch']
    ])
  })
})
