import { describe, expect, it } from 'vitest'
import { normalizeEcholChannels } from './echol-data-settings-sanitization'

describe('normalizeEcholChannels', () => {
  it('keeps only well-formed channel metadata', () => {
    const raw = JSON.parse(
      JSON.stringify({
        good: { topic: `  ${'x'.repeat(300)}  `, starred: true, muted: false, lastReadAt: 42 },
        loose: { topic: 7, starred: 'yes', muted: 1, lastReadAt: -1, extra: 'drop me' },
        nan: { lastReadAt: 'NaN' },
        '': { starred: true },
        '  ': { starred: true },
        array: [1, 2],
        nothing: null
      })
    )
    raw.inf = { lastReadAt: Number.POSITIVE_INFINITY }
    expect(normalizeEcholChannels(raw)).toEqual({
      good: { topic: 'x'.repeat(250), starred: true, muted: false, lastReadAt: 42 },
      loose: {},
      nan: {},
      inf: {}
    })
  })

  it('never lets an update reach the prototype or grow without bound', () => {
    const polluted = normalizeEcholChannels(JSON.parse('{"__proto__":{"starred":true},"a":{}}'))
    expect(Object.getPrototypeOf(polluted)).toBe(Object.prototype)
    expect(Object.keys(polluted)).toEqual(['a'])

    const many = Object.fromEntries(Array.from({ length: 600 }, (_, i) => [`g${i}`, {}]))
    expect(Object.keys(normalizeEcholChannels(many))).toHaveLength(500)

    expect(normalizeEcholChannels('nope')).toEqual({})
    expect(normalizeEcholChannels([{ starred: true }])).toEqual({})
  })
})
