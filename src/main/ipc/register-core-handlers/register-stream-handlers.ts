import type { Store } from '../../persistence/loading-store/store'
import { registerTwitchChatHandlers } from '../twitch-chat'
import { registerStreamOverlayHandlers } from '../stream-overlay'
import { registerStreamModeHandlers } from '../stream-mode'
import { registerStreamPrivacyHandlers } from '../stream-privacy'
import { registerSunoMusicHandlers } from '../suno-music'
import { registerStreamAudioHandlers } from '../stream-audio'

/** orca-stream's live-streaming IPC: Twitch chat, OBS overlays and privacy, stream mode, Suno, audio. */
export function registerStreamHandlers(store: Store): void {
  registerTwitchChatHandlers(store)
  registerStreamOverlayHandlers(store)
  registerStreamModeHandlers(store)
  registerStreamPrivacyHandlers()
  registerSunoMusicHandlers()
  registerStreamAudioHandlers()
}
