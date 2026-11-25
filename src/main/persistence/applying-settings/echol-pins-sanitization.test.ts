import { describe, expect, it } from 'vitest'
import { normalizeEcholPins } from './echol-pins-sanitization'

function pin(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'p1',
    channelId: 'c1',
    threadId: null,
    authorName: 'Scout',
    botId: 'b1',
    text: 'answer',
    pinnedAt: 10,
    sourceAt: 5,
    ...overrides
  }
}

describe('normalizeEcholPins', () => {
  it('keeps at most 100 pins per channel, newest first, one per id and per source message', () => {
    const many = Array.from({ length: 130 }, (_, index) =>
      pin({ id: `p${index}`, pinnedAt: index, sourceAt: index })
    )
    const duplicateSource = pin({ id: 'dup', pinnedAt: 1000, sourceAt: 129 })
    const duplicateId = pin({ id: 'p128', pinnedAt: 999, sourceAt: 5000 })
    const result = normalizeEcholPins({ c1: [...many, duplicateSource, duplicateId] })
    const ids = result.c1.map((entry) => entry.id)
    expect(ids).toHaveLength(100)
    expect(ids.slice(0, 3)).toEqual(['dup', 'p128', 'p127'])
    expect(ids).not.toContain('p129')
    expect(new Set(ids).size).toBe(100)
  })

  it('caps text at 8000 characters without splitting a surrogate pair', () => {
    const text = `${'a'.repeat(7999)}😀tail`
    const [kept] = normalizeEcholPins({ c1: [pin({ text })] }).c1
    expect(kept.text).toBe('a'.repeat(7999))
  })

  it('drops malformed pins, pins filed under another channel and empty channels', () => {
    const result = normalizeEcholPins({
      c1: [
        pin({ id: 'ok', threadId: 42, botId: '' }),
        pin({ id: 'wrong-channel', channelId: 'c2', sourceAt: 1 }),
        pin({ id: 'no-text', text: '   ', sourceAt: 2 }),
        pin({ id: 'bad-time', pinnedAt: Number.NaN, sourceAt: 3 }),
        'junk'
      ],
      c2: 'junk',
      c3: []
    })
    expect(Object.keys(result)).toEqual(['c1'])
    expect(result.c1).toEqual([{ ...pin({ id: 'ok' }), threadId: null, botId: null }])
    expect(normalizeEcholPins(['not a record'])).toEqual({})
  })

  it('stores a "__proto__" channel as data without touching the prototype', () => {
    const raw = JSON.parse(`{"__proto__":[${JSON.stringify(pin({ channelId: '__proto__' }))}]}`)
    const result = normalizeEcholPins(raw)
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
    expect(Object.hasOwn(result, '__proto__')).toBe(true)
  })
})
