// CONTRACT (owner: header agent). The owner's name and picture on their Echol messages.
export type EcholOwner = { name: string; avatarUrl: string | null }

export function useEcholOwner(): EcholOwner {
  return { name: 'You', avatarUrl: null }
}
