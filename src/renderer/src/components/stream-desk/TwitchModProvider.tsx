import React, { useCallback, useMemo, useState } from 'react'
import type { TwitchChatMessage } from '../../../../shared/twitch-chat-types'
import { useTwitchChatAuth } from '../right-sidebar/use-twitch-chat-auth'
import { TwitchModContext, type TwitchModContextValue } from './twitch-mod-context'
import { useTwitchModTools } from './use-twitch-mod-tools'
import { TwitchModUserDialog } from './TwitchModUserDialog'
import { TwitchBlockedTermsDialog } from './TwitchBlockedTermsDialog'

// Why: a renderer hot reload can run before Orca restarts with the preload that adds these calls.
function hasModApi(): boolean {
  return 'moderate' in window.api.twitchChat && 'getModState' in window.api.twitchChat
}

/** Gives the stream desk's chat Twitch mod tools while the streamer is signed in. */
export function TwitchModProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const auth = useTwitchChatAuth()
  const selfLogin = auth?.state === 'signed-in' && hasModApi() ? auth.login : null
  const tools = useTwitchModTools(selfLogin !== null)
  const [user, setUser] = useState<{ login: string; message?: TwitchChatMessage } | null>(null)
  const [terms, setTerms] = useState<{ prefill: string } | null>(null)

  const openUser = useCallback((login: string, message?: TwitchChatMessage) => {
    setUser({ login, message })
  }, [])
  const openBlockedTerms = useCallback((prefill = '') => {
    setUser(null)
    setTerms({ prefill })
  }, [])

  const value = useMemo<TwitchModContextValue | null>(
    () => (selfLogin ? { ...tools, selfLogin, openUser, openBlockedTerms } : null),
    [openBlockedTerms, openUser, selfLogin, tools]
  )

  return (
    <TwitchModContext.Provider value={value}>
      {children}
      {value ? (
        <>
          <TwitchModUserDialog
            key={user?.login ?? ''}
            mod={value}
            target={user}
            onOpenChange={(open) => !open && setUser(null)}
          />
          <TwitchBlockedTermsDialog
            key={terms ? 'open' : 'closed'}
            mod={value}
            prefill={terms?.prefill ?? null}
            onOpenChange={(open) => !open && setTerms(null)}
          />
        </>
      ) : null}
    </TwitchModContext.Provider>
  )
}
