import { useCallback, useMemo, useState, type RefObject } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { callBotRpc } from '@/lib/bot-hosts'
import { useBots } from '@/lib/bot-catalog'
import {
  botGroupCompletedReply,
  botGroupRoom,
  botGroupTurnReplyText,
  type BotGroup,
  type BotGroupMessage,
  type BotGroupTurn
} from '../../../../shared/bots/bot-group'
import { botGroupReplyDraft } from '../../../../shared/bots/bot-group-mentions'
import { botGroupRoomOrder } from '../../../../shared/bots/bot-group-room-order'
import type { NativeChatComposerHandle } from '../native-chat/composer/native-chat-composer-types'
import {
  readNativeChatDraftCache,
  writeNativeChatDraftCache
} from '../native-chat/drafts/native-chat-draft-views'
import { useBotGroupFileContexts } from '../bots/BotGroupTranscriptOwner'
import type { BotGroupSession } from '../bots/BotGroupSessionReader'
import { useBotGroupComposerRoom } from '../bots/use-bot-group-composer-room'
import { useBotGroupComposerTransport } from '../bots/use-bot-group-composer-transport'
import { useBotGroupRoomRead } from '../bots/use-bot-group-room-read'
import { useBotGroupTranscript } from '../bots/use-bot-group-transcript'
import { BotGroupTranscriptRows } from '../bots/bot-group-transcript-rows'
import { echolChannelTimeline, type EcholChannelSettledReply } from './echol-channel-timeline'

const EMPTY_MESSAGES: BotGroupMessage[] = []

type Reader = Pick<BotGroupTurn, 'sessionId' | 'agent'> & { operationIds: string[] }

/** One sessions' reader per member and per session a loaded turn ran in, as the group room reads them. */
function roomReaders(
  group: BotGroup | undefined,
  bots: ReturnType<typeof useBots>,
  messages: readonly BotGroupMessage[]
): Reader[] {
  if (!group) {
    return []
  }
  const bySession = new Map<string, Reader>()
  for (const member of group.members) {
    const bot = bots.find((bot) => bot.id === member.botId && bot.hostId === group.hostId)
    if (bot) {
      bySession.set(member.sessionId, {
        sessionId: member.sessionId,
        agent: bot.agent,
        operationIds: []
      })
    }
  }
  for (const message of messages) {
    for (const turn of message.turns) {
      if (!turn.revoked) {
        bySession.set(turn.sessionId, {
          sessionId: turn.sessionId,
          agent: turn.agent,
          operationIds: [...(bySession.get(turn.sessionId)?.operationIds ?? []), turn.operationId]
        })
      }
    }
  }
  return [...bySession.values()]
}

/** A turn that finished with words; null while it runs, failed, or ended without a reply. */
function settledReply(
  turn: BotGroupTurn,
  message: BotGroupMessage,
  session: BotGroupSession | undefined
): EcholChannelSettledReply | null {
  if (turn.revoked || turn.error !== undefined) {
    return null
  }
  const items =
    turn.frozenItems ?? session?.groupTurnItems(turn.operationId, turn.workerDispatchIds) ?? []
  const lifecycle = items.find((item) => item.body.kind === 'turn')?.body
  if (lifecycle?.kind === 'turn' && lifecycle.state !== 'completed') {
    return null
  }
  const done = botGroupCompletedReply(items)
  if (!done && turn.reply === undefined) {
    return null
  }
  const text = botGroupTurnReplyText(done?.full ?? turn.reply, turn.answer)
  return text ? { text, at: done?.completedAt ?? message.createdAt } : null
}

/** Everything one Echol room reads and does, over the bot group room's own hooks and transport. */
export function useEcholChannelRoom({
  roomGroup,
  threadId,
  tabId,
  composerRef
}: {
  /** The group as listed; its members are the original room's. */
  roomGroup: BotGroup
  threadId: string | undefined
  tabId: string
  composerRef: RefObject<NativeChatComposerHandle | null>
}) {
  const roomId = threadId ?? roomGroup.id
  const draftScope = `bot-group:${roomId}`
  const bots = useBots()
  const [error, setError] = useState<string | null>(null)
  const [sessions, setSessions] = useState<ReadonlyMap<string, BotGroupSession>>(() => new Map())
  const report = useCallback(
    (sessionId: string, session: BotGroupSession | null) =>
      setSessions((current) => {
        const next = new Map(current)
        if (session) {
          next.set(sessionId, session)
        } else {
          next.delete(sessionId)
        }
        return next
      }),
    []
  )
  const { data, apply, loadEarlier } = useBotGroupTranscript(roomGroup, threadId, true, setError)
  const group = data?.group ?? botGroupRoom(roomGroup, threadId)
  const fileContexts = useBotGroupFileContexts(bots, group, tabId)
  const roomContext = fileContexts.get(group.id) ?? null
  useBotGroupRoomRead(group.folderWorkspaceId, true)
  const loaded = data?.messages ?? EMPTY_MESSAGES
  const messages = useMemo(() => botGroupRoomOrder(loaded), [loaded])
  const readers = useMemo(() => roomReaders(group, bots, messages), [group, bots, messages])
  const composer = useBotGroupComposerRoom(draftScope, group, bots, (next) =>
    apply({ kind: 'group', group: botGroupRoom(next, threadId) })
  )
  const chosenId = group.members.find((member) => member.botId === composer.recipientId)?.sessionId
  const working = group.members.some((member) => sessions.get(member.sessionId)?.isWorking)
  const rows = useMemo(
    () =>
      echolChannelTimeline(messages, (turn, message) =>
        settledReply(turn, message, sessions.get(turn.sessionId))
      ),
    [messages, sessions]
  )
  const stop = useCallback(
    (botId?: string) => {
      void callBotRpc<{ results: { ok: boolean; refusal?: { message: string } }[] }>(
        group,
        'bots.groups.stop',
        { groupId: group.id, botId, threadId }
      )
        .then(({ results }) => {
          for (const result of results) {
            if (!result.ok) {
              toast.error(
                result.refusal?.message ??
                  translate('bots.groups.stopCouldNotBeConfirmed', 'Stop could not be confirmed.')
              )
            }
          }
        })
        .catch((error: unknown) => toast.error(String(error)))
    },
    [group, threadId]
  )
  const reply = useCallback(
    (botId: string) => {
      writeNativeChatDraftCache(
        draftScope,
        botGroupReplyDraft(botId, readNativeChatDraftCache(draftScope), group, bots)
      )
      composerRef.current?.focus()
    },
    [draftScope, group, bots, composerRef]
  )
  const [copyRows] = useState(() => new BotGroupTranscriptRows())
  // Counts the owner's sends, so the room can jump to its newest line after each.
  const [sends, setSends] = useState(0)
  const onSent = useCallback(
    (message: BotGroupMessage) => {
      apply({ kind: 'sent', message })
      setSends((count) => count + 1)
    },
    [apply]
  )
  const transport = useBotGroupComposerTransport({
    roomId,
    threadId,
    group,
    chosen: chosenId ? sessions.get(chosenId) : undefined,
    onSent,
    onError: setError
  })
  return {
    roomId,
    draftScope,
    group,
    loaded: data !== null,
    hasEarlier: data?.hasEarlier ?? false,
    loadEarlier,
    messages,
    rows,
    copyRows,
    sends,
    readers,
    report,
    sessions,
    fileContexts,
    roomContext,
    composer,
    agent: readers.find((reader) => reader.sessionId === chosenId)?.agent ?? 'claude',
    working,
    error,
    stop,
    reply,
    transport
  }
}

export type EcholChannelRoomState = ReturnType<typeof useEcholChannelRoom>
