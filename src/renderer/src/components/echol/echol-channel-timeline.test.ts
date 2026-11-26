import { describe, expect, it } from 'vitest'
import {
  echolChannelDaySections,
  echolChannelWithNewLine,
  type EcholChannelTimelineRow
} from './echol-channel-timeline'

const reply = (key: string, at: number, continued: boolean): EcholChannelTimelineRow => ({
  kind: 'reply',
  key,
  turn: {
    operationId: key,
    botId: 'star',
    botName: 'Star',
    avatar: null,
    agent: 'claude',
    sessionId: 's'
  },
  reply: { text: key, at },
  continued
})

describe('echolChannelWithNewLine', () => {
  it('marks the first bot line past the read mark and gives it its own header', () => {
    const rows = [reply('a', 10, false), reply('b', 20, true), reply('c', 30, true)]
    const marked = echolChannelWithNewLine(rows, 15)
    expect(marked.map((row) => row.key)).toEqual(['a', 'echol-new-line', 'b', 'c'])
    expect(marked[2]).toMatchObject({ continued: false })
    expect(echolChannelWithNewLine(rows, 30)).toBe(rows)
    expect(echolChannelWithNewLine(rows, null)).toBe(rows)
  })
})

describe('echolChannelDaySections', () => {
  it('starts a section at each day rule', () => {
    const sections = echolChannelDaySections([
      { kind: 'day', key: 'day:1', at: 1 },
      reply('a', 1, false),
      { kind: 'day', key: 'day:2', at: 2 },
      reply('b', 2, false)
    ])
    expect(sections.map((section) => [section.key, section.rows.map((row) => row.key)])).toEqual([
      ['day:1', ['a']],
      ['day:2', ['b']]
    ])
  })
})
