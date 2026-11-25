import { describe, expect, it } from 'vitest'
import type { Bot } from '../../../../shared/bot-types'
import { assertBotGroupOwner } from './bot-groups'

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the caller check reads a listed bot's id only.
const ada = { id: 'ada', name: 'Ada' } as Bot
const runtime = {
  bots: { enabled: () => true, list: () => [ada] },
  lookAround: { botOfLook: (sessionId: string) => (sessionId === 'look-1' ? ada.id : null) }
}

function allowed(
  caller: Parameters<typeof assertBotGroupOwner>[0]['caller'],
  sessionId?: string,
  plugin?: { key: string; name: string }
): boolean {
  try {
    assertBotGroupOwner({ caller, runtime, ...(plugin ? { plugin } : {}) }, sessionId)
    return true
  } catch {
    return false
  }
}

describe('who may use a bot group room', () => {
  it('lets the owner in: their windows, devices, and their own orca CLI', () => {
    expect(allowed({ kind: 'desktop' })).toBe(true)
    expect(allowed({ kind: 'paired-device', deviceId: 'phone' })).toBe(true)
    expect(allowed({ kind: 'local-cli' })).toBe(true)
    expect(allowed({ kind: 'local-cli' }, 'a-coding-agent-chat')).toBe(true)
  })

  it('refuses a bot: a room member’s chat, a bot’s own run, a plugin, an unknown caller', () => {
    expect(allowed({ kind: 'local-cli' }, 'bot-group-member-123')).toBe(false)
    expect(allowed({ kind: 'local-cli' }, 'look-1')).toBe(false)
    expect(allowed({ kind: 'local-cli' }, undefined, { key: 'p', name: 'P' })).toBe(false)
    expect(allowed(undefined)).toBe(false)
  })
})
