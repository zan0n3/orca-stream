import { describe, expect, it } from 'vitest'
import { assertBotGroupOwner } from './bot-groups'

function allowed(caller: Parameters<typeof assertBotGroupOwner>[0]['caller']): boolean {
  try {
    assertBotGroupOwner({ caller })
    return true
  } catch {
    return false
  }
}

// Why: a room speaks with the owner's authority to bots that hold the owner's connectors.
describe('who may use a bot group room', () => {
  it('lets in only the owner’s own windows and paired devices', () => {
    expect(allowed({ kind: 'desktop' })).toBe(true)
    expect(allowed({ kind: 'paired-device', deviceId: 'phone' })).toBe(true)
    expect(allowed({ kind: 'local-cli' })).toBe(false)
    expect(allowed(undefined)).toBe(false)
  })
})
