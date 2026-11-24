import { createContext, useContext } from 'react'
import type { TwitchChatMessage } from '../../../../shared/twitch-chat-types'
import type { TwitchModTools } from './use-twitch-mod-tools'

export type TwitchModContextValue = TwitchModTools & {
  /** The signed-in streamer; mod actions never target them. */
  selfLogin: string
  /** Opens the user card; pass the message when it was opened from one. */
  openUser: (login: string, message?: TwitchChatMessage) => void
  openBlockedTerms: (prefill?: string) => void
}

export const TwitchModContext = createContext<TwitchModContextValue | null>(null)

/** Null outside the stream desk or while signed out, so callers render no mod controls. */
export function useTwitchMod(): TwitchModContextValue | null {
  return useContext(TwitchModContext)
}
