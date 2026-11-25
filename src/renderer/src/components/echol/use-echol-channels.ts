// CONTRACT (owner: data agent). Replace the stub bodies; keep the exported names and signatures.
import type { EcholChannelMeta, EcholChannelSummary } from '../../../../shared/echol/echol-types'

export function useEcholChannels(): { channels: EcholChannelSummary[]; ready: boolean } {
  return { channels: [], ready: false }
}

export function useEcholChannel(_channelId: string | null): EcholChannelSummary | null {
  return null
}

export function updateEcholChannelMeta(
  _channelId: string,
  _patch: Partial<EcholChannelMeta>
): void {}

/** Marks everything up to `at` (default: now) as seen. */
export function markEcholChannelRead(_channelId: string, _at?: number): void {}
