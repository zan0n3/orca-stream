import { z } from 'zod'
import { lazyZodSchema } from './schema/lazy-zod-schema'

// Why its own file: the stream chat window (main-served page) is the only consumer, so the renderer graph stays untouched.

/** Twitch caps timeouts at two weeks and reasons at 500 characters. */
export const TWITCH_MAX_TIMEOUT_SECONDS = 1_209_600
const MAX_REASON_LENGTH = 500
const MAX_BLOCKED_TERM_LENGTH = 500
const login = lazyZodSchema(() =>
  z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{1,25}$/)
)
const reason = lazyZodSchema(() => z.string().trim().max(MAX_REASON_LENGTH).optional())

export const twitchModActionSchema = lazyZodSchema(() =>
  z.discriminatedUnion('type', [
    z.object({
      type: z.literal('delete-message'),
      messageId: z.string().min(1).max(100)
    }),
    z.object({ type: z.literal('clear-chat') }),
    z.object({
      type: z.literal('timeout'),
      login,
      seconds: z.number().int().min(1).max(TWITCH_MAX_TIMEOUT_SECONDS),
      reason
    }),
    z.object({ type: z.literal('ban'), login, reason }),
    z.object({ type: z.literal('unban'), login }),
    z.object({
      type: z.literal('warn'),
      login,
      reason: z.string().trim().min(1).max(MAX_REASON_LENGTH)
    }),
    z.object({ type: z.literal('mod'), login, enabled: z.boolean() }),
    z.object({ type: z.literal('vip'), login, enabled: z.boolean() }),
    z.object({ type: z.literal('shield'), enabled: z.boolean() }),
    z.object({
      type: z.literal('chat-settings'),
      // Why minutes/seconds as numbers or null: null turns the mode off, a number turns it on with that wait.
      settings: z
        .object({
          slowModeSeconds: z.number().int().min(3).max(120).nullable(),
          followerModeMinutes: z.number().int().min(0).max(129_600).nullable(),
          emoteMode: z.boolean(),
          subscriberMode: z.boolean(),
          uniqueChatMode: z.boolean()
        })
        .partial()
    }),
    z.object({
      type: z.literal('add-blocked-term'),
      text: z.string().trim().min(2).max(MAX_BLOCKED_TERM_LENGTH)
    }),
    z.object({
      type: z.literal('remove-blocked-term'),
      id: z.string().min(1).max(100)
    })
  ])
)
export type TwitchModAction = z.infer<typeof twitchModActionSchema>

export type TwitchChatModes = {
  slowModeSeconds: number | null
  followerModeMinutes: number | null
  emoteMode: boolean
  subscriberMode: boolean
  uniqueChatMode: boolean
}

export type TwitchBlockedTerm = { id: string; text: string }

/** A null part means Twitch would not tell us (e.g. a scope the sign-in predates). */
export type TwitchModState = {
  modes: TwitchChatModes | null
  shieldActive: boolean | null
  blockedTerms: TwitchBlockedTerm[] | null
  /** Set when mod tools need a fresh Twitch sign-in for new permissions. */
  needsReauth: boolean
}

export type TwitchModResult = { ok: true; message: string } | { ok: false; error: string }
