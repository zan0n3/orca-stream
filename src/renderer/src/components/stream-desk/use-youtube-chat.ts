import { useEffect, useState } from 'react'
import type { YouTubeChatMessage, YouTubeChatState } from '../../../../shared/youtube-live-chat'

/** YouTube broadcast state and the messages read from its popout chat (stream desk only). */
export function useYouTubeChat(): {
  state: YouTubeChatState | null
  messages: YouTubeChatMessage[]
} {
  const [state, setState] = useState<YouTubeChatState | null>(null)
  const [messages, setMessages] = useState<YouTubeChatMessage[]>([])
  useEffect(() => {
    const api = window.api.youtubeChat
    // Why guard: a renderer hot reload can run before the main process has this API.
    if (!api) {
      return
    }
    let disposed = false
    let pushedState = false
    let pushedMessages = false
    const offState = api.onStateChanged((next) => {
      pushedState = true
      if (!disposed) {
        setState(next)
      }
    })
    const offMessages = api.onMessagesChanged((next) => {
      pushedMessages = true
      if (!disposed) {
        setMessages(next)
      }
    })
    void api.getState().then(
      (next) => {
        if (!disposed && !pushedState) {
          setState(next)
        }
      },
      () => {}
    )
    void api.getMessages().then(
      (next) => {
        if (!disposed && !pushedMessages) {
          setMessages(next)
        }
      },
      () => {}
    )
    return () => {
      disposed = true
      offState()
      offMessages()
    }
  }, [])
  return { state, messages }
}
