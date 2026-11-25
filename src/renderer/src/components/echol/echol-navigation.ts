// CONTRACT (owner: shell agent). Replace the stub bodies; keep the exported names and signatures.

export type EcholSelection = { channelId: string | null; threadId: string | null }

/** Shows the Echol page; with a channel (and optional thread) selected. */
export function openEchol(_channelId?: string, _threadId?: string): void {}

export function useEcholSelection(): EcholSelection {
  return { channelId: null, threadId: null }
}
