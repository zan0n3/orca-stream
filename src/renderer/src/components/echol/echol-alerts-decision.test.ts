import { describe, expect, it } from 'vitest'
import { nextEcholAlerts } from './echol-alerts-decision'
import { echolSearchSnippet } from './echol-alerts-search-match'

const channel = (
  id: string,
  latest: { authorName: string | null; text: string; at: number } | null,
  muted = false
) => ({ id, name: id, latest, muted })

describe('nextEcholAlerts', () => {
  it('alerts once per new bot answer, never on the startup baseline, the owner, mute or the open channel', () => {
    const start = nextEcholAlerts(
      new Map(),
      [channel('a', { authorName: 'Ada', text: 'old', at: 1 })],
      null
    )
    expect(start.alerts).toEqual([])

    const listing = [
      channel('a', { authorName: 'Ada', text: '\n  Done.\nMore detail', at: 2 }),
      channel('b', { authorName: null, text: 'me', at: 2 })
    ]
    const seenB = new Map([...start.seen, ['b', 1]])
    const next = nextEcholAlerts(seenB, listing, null)
    expect(next.alerts).toEqual([
      { channelId: 'a', channelName: 'a', botName: 'Ada', line: 'Done.', at: 2 }
    ])
    expect(nextEcholAlerts(next.seen, listing, null).alerts).toEqual([])

    const later = [channel('a', { authorName: 'Ada', text: 'x', at: 3 })]
    expect(nextEcholAlerts(next.seen, later, 'a').alerts).toEqual([])
    expect(nextEcholAlerts(next.seen, [{ ...later[0], muted: true }], null).alerts).toEqual([])
    // A stale listing never rewinds the record, so the same answer can't alert twice.
    const rewound = nextEcholAlerts(
      next.seen,
      [channel('a', { authorName: 'Ada', text: 'x', at: 1 })],
      null
    )
    expect(nextEcholAlerts(rewound.seen, listing, null).alerts).toEqual([])
  })
})

describe('echolSearchSnippet', () => {
  it('marks the first case-insensitive match and cannot be faked by markers in the text', () => {
    expect(echolSearchSnippet('Deploy  the\nBuild now', 'build', 4)).toBe('…the [[Build]] now')
    expect(echolSearchSnippet('[[x]] build', 'build')).toBe('[x] [[build]]')
    expect(echolSearchSnippet('nothing here', 'build')).toBeNull()
  })
})
