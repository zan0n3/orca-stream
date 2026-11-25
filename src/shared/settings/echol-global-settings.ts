import type { EcholChannelMeta } from '../echol/echol-types'
import type { EcholPin } from '../echol/echol-pins'

/** Echol's per-channel metadata, keyed by bot group id. */
export type EcholGlobalSettings = {
  echolChannels?: Record<string, EcholChannelMeta>
  /** Pinned messages per channel id, newest first. */
  echolPins?: Record<string, EcholPin[]>
}
