import { describe, expect, it } from 'vitest'
import { rankEcholSwitcherCandidates, type EcholSwitcherCandidate } from './echol-switcher-ranking'
import { adjacentEcholChannelId, nextUnreadEcholChannelId } from './echol-switcher-channel-cycle'

const channel = (name: string, unread = false): EcholSwitcherCandidate => ({
  key: `channel:${name}`,
  kind: 'channel',
  name,
  unread
})
const bot = (name: string): EcholSwitcherCandidate => ({
  key: `bot:${name}`,
  kind: 'bot',
  name,
  unread: false
})
const keys = (list: EcholSwitcherCandidate[]): string[] => list.map((entry) => entry.key)

describe('rankEcholSwitcherCandidates', () => {
  const candidates = [
    channel('general'),
    channel('design-review', true),
    channel('release'),
    bot('Reviewer'),
    bot('Gardener')
  ]

  it('browses recents, then unread channels, then channels, then bots', () => {
    expect(keys(rankEcholSwitcherCandidates(candidates, '', ['bot:Gardener']))).toEqual([
      'bot:Gardener',
      'channel:design-review',
      'channel:general',
      'channel:release',
      'bot:Reviewer'
    ])
  })

  it('ranks by match strength, then unread; subsequence last; # and @ filter by kind', () => {
    expect(keys(rankEcholSwitcherCandidates(candidates, 'rev', []))).toEqual([
      'bot:Reviewer',
      'channel:design-review'
    ])
    const ties = [channel('ops-alpha'), channel('ops-beta', true)]
    expect(keys(rankEcholSwitcherCandidates(ties, 'ops', []))).toEqual([
      'channel:ops-beta',
      'channel:ops-alpha'
    ])
    expect(keys(rankEcholSwitcherCandidates(candidates, 'gnrl', []))).toEqual(['channel:general'])
    expect(keys(rankEcholSwitcherCandidates(candidates, '#rev', []))).toEqual([
      'channel:design-review'
    ])
    expect(keys(rankEcholSwitcherCandidates(candidates, '@rev', []))).toEqual(['bot:Reviewer'])
  })
})

describe('channel cycling', () => {
  const ids = ['a', 'b', 'c']

  it('wraps both ways and starts at an end when nothing is open', () => {
    expect(adjacentEcholChannelId(ids, 'c', 1)).toBe('a')
    expect(adjacentEcholChannelId(ids, 'a', -1)).toBe('c')
    expect(adjacentEcholChannelId(ids, null, 1)).toBe('a')
    expect(adjacentEcholChannelId(ids, null, -1)).toBe('c')
    expect(adjacentEcholChannelId([], null, 1)).toBeNull()
  })

  it('finds the next unread, unmuted channel after the open one, wrapping', () => {
    const channels = [
      { id: 'a', unread: true, muted: false },
      { id: 'b', unread: true, muted: true },
      { id: 'c', unread: false, muted: false },
      { id: 'd', unread: true, muted: false }
    ]
    expect(nextUnreadEcholChannelId(channels, 'a')).toBe('d')
    expect(nextUnreadEcholChannelId(channels, 'd')).toBe('a')
    expect(nextUnreadEcholChannelId([channels[0]], 'a')).toBeNull()
  })
})
