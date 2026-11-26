// A channel's members as its header and details show them: bots here, then bots on paired computers.
import { useMemo } from 'react'
import { useBots } from '@/lib/bot-catalog'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup, BotGroupRemoteMember } from '../../../../shared/bots/bot-group'
import { remoteMemberKey } from '../../../../shared/bots/bot-group-mentions'

export type EcholRosterMember =
  | { key: string; kind: 'local'; name: string; bot: Bot }
  | { key: string; kind: 'remote'; name: string; member: BotGroupRemoteMember }

export function useEcholRoster(group: BotGroup): EcholRosterMember[] {
  const bots = useBots()
  return useMemo(() => {
    const local = group.members.flatMap((member): EcholRosterMember[] => {
      const bot = bots.find((entry) => entry.id === member.botId && entry.hostId === group.hostId)
      return bot ? [{ key: `${bot.hostId}:${bot.id}`, kind: 'local', name: bot.name, bot }] : []
    })
    const remote = (group.remoteMembers ?? []).map((member): EcholRosterMember => ({
      key: remoteMemberKey(member),
      kind: 'remote',
      name: member.name,
      member
    }))
    return [...local, ...remote]
  }, [bots, group])
}
