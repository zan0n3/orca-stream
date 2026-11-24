import type {
  TwitchModAction,
  TwitchModResult,
  TwitchModState
} from '../../shared/twitch-chat-moderation'
import { TwitchApiError, getTwitchUserId, type TwitchFetch } from './twitch-api'
import type { TwitchChannelContext, TwitchChatSender } from './twitch-chat-sender'
import {
  addTwitchBlockedTerm,
  banTwitchUser,
  deleteTwitchChatMessages,
  getTwitchBlockedTerms,
  getTwitchChatModes,
  getTwitchShieldMode,
  isTwitchMissingScopeError,
  removeTwitchBlockedTerm,
  setTwitchRole,
  setTwitchShieldMode,
  unbanTwitchUser,
  updateTwitchChatModes,
  warnTwitchUser,
  type TwitchModContext
} from './twitch-moderation-api'

const REAUTH_MESSAGE =
  'Mod tools need new Twitch permissions. Sign out and sign in to Twitch again in Orca settings.'

export function describeTimeout(seconds: number): string {
  if (seconds % 86_400 === 0) {
    return `${seconds / 86_400}d`
  }
  if (seconds % 3600 === 0) {
    return `${seconds / 3600}h`
  }
  return seconds % 60 === 0 ? `${seconds / 60}m` : `${seconds}s`
}

function errorText(error: unknown): string {
  if (isTwitchMissingScopeError(error)) {
    return REAUTH_MESSAGE
  }
  if (error instanceof TwitchApiError && error.status === 403) {
    return `Twitch refused: ${error.message} (you need to be the broadcaster or a moderator).`
  }
  return error instanceof Error ? error.message : String(error)
}

/** Moderation actions for the stream chat window, run as the signed-in Twitch user. */
export class TwitchChatModerator {
  private readonly userIds = new Map<string, string>()

  constructor(
    private readonly fetch: TwitchFetch,
    private readonly sender: TwitchChatSender
  ) {}

  async getState(): Promise<TwitchModState> {
    if (this.sender.getAuthState().state !== 'signed-in') {
      return { modes: null, shieldActive: null, blockedTerms: null, needsReauth: false }
    }
    return this.sender.withChannel(async (channel) => {
      const ctx = this.context(channel)
      // Why settled: each read needs its own scope; one missing should not hide the others.
      const [modes, shield, terms] = await Promise.allSettled([
        getTwitchChatModes(this.fetch, ctx),
        getTwitchShieldMode(this.fetch, ctx),
        getTwitchBlockedTerms(this.fetch, ctx)
      ])
      const results = [modes, shield, terms]
      return {
        modes: modes.status === 'fulfilled' ? modes.value : null,
        shieldActive: shield.status === 'fulfilled' ? shield.value : null,
        blockedTerms: terms.status === 'fulfilled' ? terms.value : null,
        needsReauth: results.some(
          (result) => result.status === 'rejected' && isTwitchMissingScopeError(result.reason)
        )
      }
    })
  }

  async run(action: TwitchModAction): Promise<TwitchModResult> {
    if (this.sender.getAuthState().state !== 'signed-in') {
      return { ok: false, error: 'Sign in to Twitch in Orca settings to moderate.' }
    }
    try {
      const message = await this.sender.withChannel((channel) =>
        this.apply(this.context(channel), channel.auth.login, action)
      )
      return { ok: true, message }
    } catch (error) {
      return { ok: false, error: errorText(error) }
    }
  }

  private context(channel: TwitchChannelContext): TwitchModContext {
    return {
      clientId: channel.auth.clientId,
      accessToken: channel.auth.accessToken,
      broadcasterId: channel.broadcasterId,
      moderatorId: channel.auth.userId
    }
  }

  private async userId(ctx: TwitchModContext, login: string): Promise<string> {
    const cached = this.userIds.get(login)
    if (cached) {
      return cached
    }
    const id = await getTwitchUserId(this.fetch, ctx.clientId, ctx.accessToken, login)
    if (!id) {
      throw new Error(`Twitch has no user named “${login}”.`)
    }
    this.userIds.set(login, id)
    return id
  }

  private async apply(
    ctx: TwitchModContext,
    selfLogin: string,
    action: TwitchModAction
  ): Promise<string> {
    if ('login' in action && action.login === selfLogin) {
      throw new Error('That is you.')
    }
    switch (action.type) {
      case 'delete-message':
        await deleteTwitchChatMessages(this.fetch, ctx, action.messageId)
        return 'Message deleted.'
      case 'clear-chat':
        await deleteTwitchChatMessages(this.fetch, ctx)
        return 'Chat cleared.'
      case 'timeout':
        await banTwitchUser(
          this.fetch,
          ctx,
          await this.userId(ctx, action.login),
          action.seconds,
          action.reason
        )
        return `${action.login} timed out for ${describeTimeout(action.seconds)}.`
      case 'ban':
        await banTwitchUser(
          this.fetch,
          ctx,
          await this.userId(ctx, action.login),
          undefined,
          action.reason
        )
        return `${action.login} banned.`
      case 'unban':
        await unbanTwitchUser(this.fetch, ctx, await this.userId(ctx, action.login))
        return `${action.login} unbanned.`
      case 'warn':
        await warnTwitchUser(this.fetch, ctx, await this.userId(ctx, action.login), action.reason)
        return `${action.login} warned.`
      case 'mod':
      case 'vip': {
        const userId = await this.userId(ctx, action.login)
        await setTwitchRole(this.fetch, ctx, action.type, userId, action.enabled)
        const role = action.type === 'mod' ? 'moderator' : 'VIP'
        return action.enabled
          ? `${action.login} is now a ${role}.`
          : `${action.login} is no longer a ${role}.`
      }
      case 'shield':
        await setTwitchShieldMode(this.fetch, ctx, action.enabled)
        return action.enabled ? 'Shield mode on.' : 'Shield mode off.'
      case 'chat-settings':
        await updateTwitchChatModes(this.fetch, ctx, action.settings)
        return 'Chat settings updated.'
      case 'add-blocked-term':
        await addTwitchBlockedTerm(this.fetch, ctx, action.text)
        return `Blocked “${action.text}”.`
      case 'remove-blocked-term':
        await removeTwitchBlockedTerm(this.fetch, ctx, action.id)
        return 'Blocked term removed.'
    }
  }
}
