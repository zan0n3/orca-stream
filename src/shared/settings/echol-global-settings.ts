import type { EcholChannelMeta } from '../echol/echol-types'
import type { EcholPin } from '../echol/echol-pins'

/** The owner's name and picture on their Echol posts; `avatar` is a png/jpeg/webp data URL. */
export type EcholOwnerProfile = { name?: string; avatar?: string }

/** Echol's per-channel metadata, keyed by bot group id. */
export type EcholGlobalSettings = {
  echolChannels?: Record<string, EcholChannelMeta>
  /** Pinned messages per channel id, newest first. */
  echolPins?: Record<string, EcholPin[]>
  echolOwner?: EcholOwnerProfile
}
