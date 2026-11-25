import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { TwitchChatMessage } from '../../shared/twitch-chat-types'
import { TwitchChatHistoryStore } from './twitch-chat-history-store'
import { TwitchChatClient } from './twitch-chat-client'

const message = (id: string): TwitchChatMessage => ({
  id,
  login: 'viewer',
  displayName: 'Viewer',
  text: `hello ${id}`,
  isAction: false,
  sentAt: 1,
  color: null
})

function setup(now = { value: 1_000_000 }) {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'twitch-history-')), 'history.json')
  return { file, now, store: new TwitchChatHistoryStore(file, () => now.value) }
}

const snapshot = (channel: string | null, messages: TwitchChatMessage[]) => ({
  revision: 1,
  channel,
  status: 'connected' as const,
  messages
})

describe('TwitchChatHistoryStore', () => {
  it('round-trips the latest snapshot for the same channel', async () => {
    const { store } = setup()
    store.save(snapshot('zan0n3', [message('a')]))
    store.save(snapshot('zan0n3', [message('a'), message('b')]))
    await store.flush()
    expect((await store.load('zan0n3')).map((m) => m.id)).toEqual(['a', 'b'])
  })

  it('ignores history for another channel, stale history and a missing file', async () => {
    const { store, now } = setup()
    expect(await store.load('zan0n3')).toEqual([])
    store.save(snapshot('zan0n3', [message('a')]))
    await store.flush()
    expect(await store.load('someone_else')).toEqual([])
    now.value += 13 * 60 * 60_000
    expect(await store.load('zan0n3')).toEqual([])
  })

  it('does not write a snapshot without a channel', async () => {
    const { store, file } = setup()
    store.save(snapshot(null, [message('a')]))
    await store.flush()
    expect(() => readFileSync(file)).toThrow()
  })
})

describe('TwitchChatClient.restoreMessages', () => {
  const client = () =>
    new TwitchChatClient({
      createSocket: () => ({ send: () => {}, close: () => {} }),
      onChange: () => {}
    })

  it('seeds an empty log for the current channel only', async () => {
    const chat = client()
    chat.setChannel('zan0n3')
    chat.restoreMessages('other', [message('x')])
    expect(chat.getSnapshot().messages).toEqual([])
    chat.restoreMessages('zan0n3', [message('a')])
    expect(chat.getSnapshot().messages.map((m) => m.id)).toEqual(['a'])
    chat.restoreMessages('zan0n3', [message('b')])
    expect(chat.getSnapshot().messages.map((m) => m.id)).toEqual(['a'])
    chat.dispose()
  })
})
