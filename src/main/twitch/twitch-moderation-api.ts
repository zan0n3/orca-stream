import { z } from 'zod'
import type { TwitchBlockedTerm, TwitchChatModes } from '../../shared/twitch-chat-moderation'
import {
  TWITCH_HELIX_URL,
  TwitchApiError,
  helixHeaders,
  twitchRequest,
  type HelixAuth,
  type TwitchFetch
} from './twitch-api'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

/** The channel being moderated and who is acting on it (the signed-in user). */
export type TwitchModContext = HelixAuth & {
  broadcasterId: string
  moderatorId: string
}

// Why unknown: 204 replies have no body, and callers only care that Twitch accepted the change.
const anyBody = lazyZodSchema(() => z.unknown())
const chatSettingsSchema = lazyZodSchema(() =>
  z.object({
    data: z.array(
      z.object({
        slow_mode: z.boolean(),
        slow_mode_wait_time: z.number().nullable(),
        follower_mode: z.boolean(),
        follower_mode_duration: z.number().nullable(),
        emote_mode: z.boolean(),
        subscriber_mode: z.boolean(),
        unique_chat_mode: z.boolean()
      })
    )
  })
)
const shieldSchema = lazyZodSchema(() =>
  z.object({
    data: z.array(z.object({ is_active: z.boolean() }))
  })
)
const blockedTermsSchema = lazyZodSchema(() =>
  z.object({
    data: z.array(z.object({ id: z.string(), text: z.string() }))
  })
)

/** Twitch says this when the sign-in predates a scope; the fix is signing in again. */
export function isTwitchMissingScopeError(error: unknown): boolean {
  return error instanceof TwitchApiError && /missing scope/i.test(error.message)
}

function call<T>(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  method: string,
  path: string,
  query: Record<string, string>,
  schema: z.ZodType<T>,
  body?: unknown
): Promise<T> {
  const params = new URLSearchParams(query).toString()
  return twitchRequest(
    fetch,
    `${TWITCH_HELIX_URL}${path}?${params}`,
    {
      method,
      headers: {
        ...helixHeaders(ctx.clientId, ctx.accessToken),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    },
    schema
  )
}

const modQuery = (ctx: TwitchModContext): Record<string, string> => ({
  broadcaster_id: ctx.broadcasterId,
  moderator_id: ctx.moderatorId
})

/** Omit `messageId` to clear the whole chat. */
export async function deleteTwitchChatMessages(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  messageId?: string
): Promise<void> {
  const query = messageId ? { ...modQuery(ctx), message_id: messageId } : modQuery(ctx)
  await call(fetch, ctx, 'DELETE', '/moderation/chat', query, anyBody)
}

/** Omit `seconds` for a permanent ban. */
export async function banTwitchUser(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  userId: string,
  seconds: number | undefined,
  reason: string | undefined
): Promise<void> {
  const data = {
    user_id: userId,
    ...(seconds === undefined ? {} : { duration: seconds }),
    ...(reason ? { reason } : {})
  }
  await call(fetch, ctx, 'POST', '/moderation/bans', modQuery(ctx), anyBody, { data })
}

export async function unbanTwitchUser(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  userId: string
): Promise<void> {
  await call(
    fetch,
    ctx,
    'DELETE',
    '/moderation/bans',
    { ...modQuery(ctx), user_id: userId },
    anyBody
  )
}

export async function warnTwitchUser(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  userId: string,
  reason: string
): Promise<void> {
  await call(fetch, ctx, 'POST', '/moderation/warnings', modQuery(ctx), anyBody, {
    data: { user_id: userId, reason }
  })
}

/** Broadcaster-only: Twitch refuses this for moderators. */
export async function setTwitchRole(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  role: 'mod' | 'vip',
  userId: string,
  enabled: boolean
): Promise<void> {
  const path = role === 'mod' ? '/moderation/moderators' : '/channels/vips'
  await call(
    fetch,
    ctx,
    enabled ? 'POST' : 'DELETE',
    path,
    { broadcaster_id: ctx.broadcasterId, user_id: userId },
    anyBody
  )
}

export async function getTwitchChatModes(
  fetch: TwitchFetch,
  ctx: TwitchModContext
): Promise<TwitchChatModes | null> {
  const raw = await call(fetch, ctx, 'GET', '/chat/settings', modQuery(ctx), chatSettingsSchema)
  const settings = raw.data[0]
  if (!settings) {
    return null
  }
  return {
    slowModeSeconds: settings.slow_mode ? (settings.slow_mode_wait_time ?? 30) : null,
    followerModeMinutes: settings.follower_mode ? (settings.follower_mode_duration ?? 0) : null,
    emoteMode: settings.emote_mode,
    subscriberMode: settings.subscriber_mode,
    uniqueChatMode: settings.unique_chat_mode
  }
}

export async function updateTwitchChatModes(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  modes: Partial<TwitchChatModes>
): Promise<void> {
  const body: Record<string, unknown> = {}
  if (modes.slowModeSeconds !== undefined) {
    body.slow_mode = modes.slowModeSeconds !== null
    if (modes.slowModeSeconds !== null) {
      body.slow_mode_wait_time = modes.slowModeSeconds
    }
  }
  if (modes.followerModeMinutes !== undefined) {
    body.follower_mode = modes.followerModeMinutes !== null
    if (modes.followerModeMinutes !== null) {
      body.follower_mode_duration = modes.followerModeMinutes
    }
  }
  if (modes.emoteMode !== undefined) {
    body.emote_mode = modes.emoteMode
  }
  if (modes.subscriberMode !== undefined) {
    body.subscriber_mode = modes.subscriberMode
  }
  if (modes.uniqueChatMode !== undefined) {
    body.unique_chat_mode = modes.uniqueChatMode
  }
  await call(fetch, ctx, 'PATCH', '/chat/settings', modQuery(ctx), anyBody, body)
}

export async function getTwitchShieldMode(
  fetch: TwitchFetch,
  ctx: TwitchModContext
): Promise<boolean> {
  const raw = await call(fetch, ctx, 'GET', '/moderation/shield_mode', modQuery(ctx), shieldSchema)
  return raw.data[0]?.is_active ?? false
}

export async function setTwitchShieldMode(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  active: boolean
): Promise<void> {
  await call(fetch, ctx, 'PUT', '/moderation/shield_mode', modQuery(ctx), anyBody, {
    is_active: active
  })
}

/** First page (up to 100) of the channel's blocked terms. */
export async function getTwitchBlockedTerms(
  fetch: TwitchFetch,
  ctx: TwitchModContext
): Promise<TwitchBlockedTerm[]> {
  const raw = await call(
    fetch,
    ctx,
    'GET',
    '/moderation/blocked_terms',
    { ...modQuery(ctx), first: '100' },
    blockedTermsSchema
  )
  return raw.data.map((term) => ({ id: term.id, text: term.text }))
}

export async function addTwitchBlockedTerm(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  text: string
): Promise<void> {
  await call(fetch, ctx, 'POST', '/moderation/blocked_terms', modQuery(ctx), anyBody, { text })
}

export async function removeTwitchBlockedTerm(
  fetch: TwitchFetch,
  ctx: TwitchModContext,
  id: string
): Promise<void> {
  await call(fetch, ctx, 'DELETE', '/moderation/blocked_terms', { ...modQuery(ctx), id }, anyBody)
}
