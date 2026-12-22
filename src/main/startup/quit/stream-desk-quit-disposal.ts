import { disposeStreamMode } from '../../ipc/stream-mode'
import { disposeStreamOverlay } from '../../ipc/stream-overlay'
import { disposeTwitchChat } from '../../ipc/twitch-chat'

/** Stream mode, the overlay hub and the Twitch connection, closed once quit is committed. */
export function disposeStreamDesk(): void {
  disposeStreamMode()
  disposeStreamOverlay()
  disposeTwitchChat()
}
