import { describe, expect, it } from 'vitest'
import { parseEcholReplyMode, resolveEcholChannel } from './echol-channel-resolution'

const channel = (id: string, name: string) => ({ id, name })

const refusal = (run: () => unknown) => {
  try {
    run()
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

describe('orca echol --channel', () => {
  const groups = [
    channel('g-1', 'General'),
    channel('g-2', 'Release'),
    channel('g-3', 'release'),
    channel('General', 'Other')
  ]

  it('takes an exact id first, then a name in any case with an optional #', () => {
    expect(resolveEcholChannel(groups, 'g-2').id).toBe('g-2')
    expect(resolveEcholChannel(groups, 'General').id).toBe('General')
    expect(resolveEcholChannel(groups, '#general').id).toBe('g-1')
    expect(resolveEcholChannel(groups, ' #GENERAL ').id).toBe('g-1')
  })

  it('refuses a name that fits several channels, or none', () => {
    expect(refusal(() => resolveEcholChannel(groups, '#release'))).toMatch(/2 channels.*g-2, g-3/)
    expect(refusal(() => resolveEcholChannel(groups, 'nope'))).toMatch(/No channel named nope/)
    expect(refusal(() => resolveEcholChannel([], 'nope'))).toMatch(/no channels yet/)
  })
})

describe('orca echol --reply', () => {
  const members = [
    { id: 'b-1', name: 'Ada' },
    { id: 'b-2', name: 'All' }
  ]

  it('reads all and mentions as modes, anything else as a member bot', () => {
    expect(parseEcholReplyMode('ALL', members)).toEqual({ kind: 'all' })
    expect(parseEcholReplyMode('mentions', members)).toEqual({ kind: 'mentions' })
    expect(parseEcholReplyMode('ada', members)).toEqual({ kind: 'bot', botId: 'b-1' })
    expect(refusal(() => parseEcholReplyMode('Bob', members))).toMatch(/Ada, All/)
  })
})
