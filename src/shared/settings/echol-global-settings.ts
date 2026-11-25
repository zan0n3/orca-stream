import type { EcholChannelMeta } from '../echol/echol-types'

/** Echol's per-channel metadata, keyed by bot group id. */
export type EcholGlobalSettings = {
  echolChannels?: Record<string, EcholChannelMeta>
}
