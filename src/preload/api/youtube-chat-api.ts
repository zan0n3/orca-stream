import type { YouTubeChatMessage, YouTubeChatState } from '../../shared/youtube-live-chat'

export type YouTubeChatSetVideoResult = { ok: true } | { ok: false; error: string }

export type YouTubeChatApi = {
  /** Null outside the stream desk window; main only answers that window. */
  getState: () => Promise<YouTubeChatState | null>
  getMessages: () => Promise<YouTubeChatMessage[]>
  onStateChanged: (callback: (state: YouTubeChatState) => void) => () => void
  onMessagesChanged: (callback: (messages: YouTubeChatMessage[]) => void) => () => void
  /** Rectangle (CSS px, window coordinates) the embedded popout chat covers; null hides it. */
  setBounds: (bounds: { x: number; y: number; width: number; height: number } | null) => void
  /** Video id or link; empty goes back to finding the broadcast on the channel's /live page. */
  setVideo: (input: string) => Promise<YouTubeChatSetVideoResult>
  recheck: () => Promise<void>
}
