// CONTRACT (owner: alerts agent). Unread channels (not muted) for the app-rail badge.
import { useEcholChannels } from './use-echol-channels'

export function useEcholUnreadCount(): number {
  const { channels } = useEcholChannels()
  return channels.filter((channel) => channel.unread && !channel.muted).length
}
