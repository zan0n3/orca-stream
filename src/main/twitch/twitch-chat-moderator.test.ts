import { describe, expect, it } from 'vitest'
import { twitchModActionSchema } from '../../shared/twitch-chat-moderation'
import { TwitchChatModerator, describeTimeout } from './twitch-chat-moderator'
import { TwitchChatSender, type StoredTwitchAuth } from './twitch-chat-sender'

type Call = { method: string; url: URL; body: unknown }
type Route = (call: Call) => { status: number; body?: unknown }

const NOW = 1_700_000_000_000
const signedIn: StoredTwitchAuth = {
  clientId: 'client123',
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  expiresAt: NOW + 3_600_000,
  login: 'streamer',
  userId: '42'
}

async function setup(route: Route, auth: StoredTwitchAuth | null = signedIn) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const call = {
      method: init.method ?? 'GET',
      url: new URL(url),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    }
    calls.push(call)
    if (call.url.pathname === '/helix/users') {
      return Response.json({
        data: [{ id: '777', login: call.url.searchParams.get('login') }]
      })
    }
    const { status, body } = route(call)
    return status === 204 ? new Response(null, { status }) : Response.json(body ?? {}, { status })
  }
  const sender = new TwitchChatSender({
    fetch,
    store: { read: async () => auth, save: async () => {}, clear: async () => {} },
    getClientId: () => 'client123',
    getChannel: () => 'streamer',
    onChange: () => {},
    now: () => NOW
  })
  await sender.whenLoaded()
  return { moderator: new TwitchChatModerator(fetch, sender), calls }
}

describe('TwitchChatModerator', () => {
  it('times a viewer out by looking up their user id', async () => {
    const { moderator, calls } = await setup(() => ({
      status: 200,
      body: { data: [] }
    }))
    const result = await moderator.run({
      type: 'timeout',
      login: 'troll',
      seconds: 600
    })
    expect(result).toEqual({ ok: true, message: 'troll timed out for 10m.' })
    const ban = calls.find((call) => call.url.pathname === '/helix/moderation/bans')!
    expect(ban.method).toBe('POST')
    expect(ban.url.searchParams.get('broadcaster_id')).toBe('42')
    expect(ban.url.searchParams.get('moderator_id')).toBe('42')
    expect(ban.body).toEqual({ data: { user_id: '777', duration: 600 } })
  })

  it('deletes one message, or the whole chat without an id', async () => {
    const { moderator, calls } = await setup(() => ({ status: 204 }))
    expect((await moderator.run({ type: 'delete-message', messageId: 'abc' })).ok).toBe(true)
    expect((await moderator.run({ type: 'clear-chat' })).ok).toBe(true)
    const deletes = calls.filter((call) => call.url.pathname === '/helix/moderation/chat')
    expect(deletes.map((call) => call.url.searchParams.get('message_id'))).toEqual(['abc', null])
  })

  it('sends only the chat modes that changed', async () => {
    const { moderator, calls } = await setup(() => ({
      status: 200,
      body: { data: [] }
    }))
    await moderator.run({
      type: 'chat-settings',
      settings: { slowModeSeconds: null, emoteMode: true }
    })
    const patch = calls.find((call) => call.method === 'PATCH')!
    expect(patch.body).toEqual({ slow_mode: false, emote_mode: true })
  })

  it('asks for a fresh sign-in when the token predates the mod scopes', async () => {
    const { moderator } = await setup(() => ({
      status: 401,
      body: { message: 'Missing scope: moderator:manage:banned_users' }
    }))
    const result = await moderator.run({ type: 'ban', login: 'troll' })
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toMatch(/sign in to Twitch again/)
  })

  it('reports the mod state and flags reads a missing scope blocked', async () => {
    const { moderator } = await setup(({ url }) => {
      if (url.pathname === '/helix/chat/settings') {
        return {
          status: 200,
          body: {
            data: [
              {
                slow_mode: true,
                slow_mode_wait_time: 10,
                follower_mode: false,
                follower_mode_duration: null,
                emote_mode: false,
                subscriber_mode: true,
                unique_chat_mode: false
              }
            ]
          }
        }
      }
      if (url.pathname === '/helix/moderation/shield_mode') {
        return { status: 200, body: { data: [{ is_active: true }] } }
      }
      return {
        status: 401,
        body: { message: 'Missing scope: moderator:read:blocked_terms' }
      }
    })
    expect(await moderator.getState()).toEqual({
      modes: {
        slowModeSeconds: 10,
        followerModeMinutes: null,
        emoteMode: false,
        subscriberMode: true,
        uniqueChatMode: false
      },
      shieldActive: true,
      blockedTerms: null,
      needsReauth: true
    })
  })

  it('refuses to act on the signed-in user and when signed out', async () => {
    const self = await setup(() => ({ status: 204 }))
    expect(
      await self.moderator.run({
        type: 'ban',
        login: 'streamer'
      })
    ).toEqual({
      ok: false,
      error: 'That is you.'
    })
    const signedOut = await setup(() => ({ status: 204 }), null)
    expect((await signedOut.moderator.run({ type: 'clear-chat' })).ok).toBe(false)
    expect(signedOut.calls).toEqual([])
  })
})

describe('twitchModActionSchema', () => {
  it('normalizes logins and rejects malformed ones', () => {
    expect(twitchModActionSchema.parse({ type: 'unban', login: ' Troll_1 ' })).toEqual({
      type: 'unban',
      login: 'troll_1'
    })
    expect(twitchModActionSchema.safeParse({ type: 'ban', login: 'a b' }).success).toBe(false)
    expect(
      twitchModActionSchema.safeParse({
        type: 'timeout',
        login: 'x',
        seconds: 9_999_999
      }).success
    ).toBe(false)
  })
})

describe('describeTimeout', () => {
  it('uses the largest whole unit', () => {
    expect([60, 600, 3600, 86_400, 90].map(describeTimeout)).toEqual([
      '1m',
      '10m',
      '1h',
      '1d',
      '90s'
    ])
  })
})
