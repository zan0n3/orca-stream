// Which bots of a channel can show a canvas: its members as the bot list knows them, and their boards.
import { useMemo } from 'react'
import { useBots } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { useBotGroups } from '@/lib/bot-group-list'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { useBotBoards, type BotBoardState } from '../bots/board/use-bot-board'

export type EcholCanvasBots = {
  /** Every member the bot list knows, in the channel's order. */
  bots: readonly Bot[]
  /** Each member's board, by `botRefKey`. */
  boards: ReadonlyMap<string, BotBoardState>
  /** The bot that answers the channel's posts, when one alone does. */
  replyingKey: string | null
}

function channelMembers(group: BotGroup | undefined, all: readonly Bot[]): Bot[] {
  if (!group) {
    return []
  }
  const find = (hostId: string, id: string): Bot | undefined =>
    all.find((bot) => bot.hostId === hostId && bot.id === id)
  const members = [
    ...group.members.map((member) => find(group.hostId, member.botId)),
    // A paired computer's bot shows only once its computer lists it here.
    ...(group.remoteMembers ?? []).map((member) =>
      find(toRuntimeExecutionHostId(member.environmentId), member.botId)
    )
  ]
  return members.filter((bot): bot is Bot => bot !== undefined)
}

export function useEcholCanvasBots(channelId: string, active = true): EcholCanvasBots {
  const group = useBotGroups().find((candidate) => candidate.id === channelId)
  const all = useBots()
  const bots = useMemo(() => channelMembers(group, all), [group, all])
  const boards = useBotBoards(bots, active)
  const mode = group?.replyMode
  const replyingKey =
    mode?.kind === 'bot' && group ? botRefKey({ hostId: group.hostId, id: mode.botId }) : null
  return { bots, boards, replyingKey }
}

/** Members with a board (written, or kept for them by the owner's board setting), in order. */
export function echolCanvasBotsWithBoards(canvas: EcholCanvasBots): Bot[] {
  return canvas.bots.filter((bot) => canvas.boards.get(botRefKey(bot))?.status === 'board')
}
