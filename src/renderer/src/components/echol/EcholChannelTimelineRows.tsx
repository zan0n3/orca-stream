import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import {
  botGroupOwnerMessageBlocks,
  type BotGroupMessage,
  type BotGroupTurn as Turn
} from '../../../../shared/bots/bot-group'
import { BotAvatar } from '../bots/BotAvatar'
import { BotGroupPeerRequestLine } from '../bots/BotGroupPeerRequestLine'
import { BotGroupRemoteAsk } from '../bots/BotGroupRemoteAsk'
import { BotGroupTranscriptOwner } from '../bots/BotGroupTranscriptOwner'
import { BotGroupTurn } from '../bots/BotGroupTurn'
import type { BotGroupRoomLinks } from '../bots/use-bot-group-room-links'
import { NativeChatMarkdown } from '../native-chat/markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../native-chat/markdown/code/NativeChatCodeBlock'
import { NativeChatImageAttachments } from '../native-chat/media/images/NativeChatImageAttachments'
import { MessageRow } from '../native-chat/messages/rows/NativeChatMessageRow'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { EcholChannelDaySection, EcholChannelLine, EcholChannelNewLine } from './EcholChannelLine'
import {
  echolChannelDaySections,
  echolChannelWithNewLine,
  type EcholChannelTimelineRow
} from './echol-channel-timeline'
import type { EcholChannelRoomState } from './use-echol-channel-room'
import { useEcholOwner } from './echol-owner'
import { EcholMessageOwnerAvatar } from './EcholMessageOwnerAvatar'
import { EcholMessageToolbar } from './EcholMessageToolbar'

/** The owner's post as a chat message, for the rows that draw an automation's run. */
export function echolChannelOwnerMessage(message: BotGroupMessage): NativeChatMessage {
  return {
    id: message.id,
    role: 'user',
    blocks: botGroupOwnerMessageBlocks(message),
    timestamp: message.createdAt,
    source: 'transcript',
    ...(message.automationRun ? { automationRun: message.automationRun } : {})
  }
}

function turnBot(hostId: ExecutionHostId, turn: Turn) {
  return {
    hostId,
    id: turn.botId,
    name: turn.botName,
    avatar: turn.avatar,
    avatarColor: turn.avatarColor,
    avatarOutfit: turn.avatarOutfit
  }
}

export function EcholChannelTimelineRows({
  channelId,
  threadId,
  room,
  scrollMessageToTop,
  roomLinks,
  tabId,
  unreadAfter
}: {
  channelId: string
  threadId: string | undefined
  /** The room's lines and actions; never its refs, which the compiler keeps out of props. */
  room: Pick<
    EcholChannelRoomState,
    'rows' | 'group' | 'fileContexts' | 'roomContext' | 'sessions' | 'copyRows' | 'stop' | 'reply'
  >
  scrollMessageToTop: (element: HTMLElement) => void
  roomLinks: BotGroupRoomLinks
  tabId: string
  /** The channel's read mark when it was opened: the "New" line goes before the first later line. */
  unreadAfter: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const owner = useEcholOwner()
  const ownerName = owner.name.trim() || t('echol.channel.you', 'You')
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  const toggle = (operationId: string) =>
    setOpened((current) => {
      const next = new Set(current)
      if (!next.delete(operationId)) {
        next.add(operationId)
      }
      return next
    })
  const { group, fileContexts, roomContext, sessions } = room
  const turnCard = (turn: Turn) => (
    <BotGroupTurn
      hostId={group.hostId}
      turn={turn}
      tabId={tabId}
      isVisible
      files={fileContexts.get(turn.botId) ?? null}
      roomLinks={roomLinks}
      roomRows={room.copyRows}
      session={sessions.get(turn.sessionId)}
      onStop={room.stop}
      onReply={room.reply}
      scrollMessageToTop={scrollMessageToTop}
    />
  )
  const draw = (row: EcholChannelTimelineRow): React.ReactNode => {
    switch (row.kind) {
      case 'day':
        return null
      case 'new':
        return <EcholChannelNewLine />
      case 'peer':
        return (
          <div className="px-5 py-1">
            <BotGroupPeerRequestLine message={row.message} />
          </div>
        )
      case 'remote':
        return (
          <div className="px-5 py-2">
            <BotGroupRemoteAsk ask={row.ask} />
          </div>
        )
      case 'turn':
        return <div className="px-5 py-2">{turnCard(row.turn)}</div>
      case 'post':
        return (
          <EcholChannelLine
            avatar={<EcholMessageOwnerAvatar name={ownerName} avatarUrl={owner.avatarUrl} />}
            name={ownerName}
            at={row.at}
            continued={row.continued}
            messageId={row.message.text ? row.message.id : undefined}
            actions={
              <EcholMessageToolbar
                channelId={channelId}
                threadId={threadId}
                group={group}
                message={{
                  authorName: ownerName,
                  botId: null,
                  text: row.message.text,
                  at: row.at
                }}
              />
            }
          >
            {row.message.automationRun ? (
              <MessageRow
                message={echolChannelOwnerMessage(row.message)}
                expandSignal={false}
                structuredAttachments
                runtimeContext={roomContext?.runtimeContext ?? null}
                onScrollMessageToTop={scrollMessageToTop}
              />
            ) : (
              <BotGroupTranscriptOwner
                context={roomContext}
                sessionId={null}
                tabId={tabId}
                isVisible
              >
                {row.message.text ? (
                  <NativeChatMarkdown
                    rowKey={row.message.id}
                    content={row.message.text}
                    variant="document"
                    className="text-sm"
                    renderCodeBlock={NativeChatCodeBlock}
                  />
                ) : null}
                <NativeChatImageAttachments
                  blocks={botGroupOwnerMessageBlocks(row.message)}
                  runtimeContext={roomContext?.runtimeContext ?? null}
                  className="mt-1"
                />
              </BotGroupTranscriptOwner>
            )}
          </EcholChannelLine>
        )
      case 'reply': {
        const open = opened.has(row.turn.operationId)
        return (
          <EcholChannelLine
            avatar={<BotAvatar bot={turnBot(group.hostId, row.turn)} className="size-9" />}
            name={row.turn.botName}
            badge={
              <span className="text-chat-foreground-faint">
                <Badge variant="paneLabel">{t('echol.message.botBadge', 'Bot')}</Badge>
              </span>
            }
            at={row.reply.at}
            continued={row.continued && !open}
            messageId={`${row.turn.operationId}:echol-reply`}
            actions={
              <EcholMessageToolbar
                channelId={channelId}
                threadId={threadId}
                group={group}
                message={{
                  authorName: row.turn.botName,
                  botId: row.turn.botId,
                  text: row.reply.text,
                  at: row.reply.at
                }}
                work={{ open, toggle: () => toggle(row.turn.operationId) }}
                onReplyToBot={() => room.reply(row.turn.botId)}
              />
            }
          >
            {open ? (
              <div className="pt-2">{turnCard(row.turn)}</div>
            ) : (
              <BotGroupTranscriptOwner
                context={fileContexts.get(row.turn.botId) ?? null}
                sessionId={row.turn.sessionId}
                tabId={tabId}
                isVisible
              >
                <NativeChatMarkdown
                  rowKey={`${row.turn.operationId}:echol-reply`}
                  // Why: answers can hold ::orca-visual blocks, drawn in the member session's visual owner.
                  visualMessageId={`${row.turn.operationId}:echol-reply`}
                  content={row.reply.text}
                  variant="document"
                  className="text-sm"
                  renderCodeBlock={NativeChatCodeBlock}
                />
              </BotGroupTranscriptOwner>
            )}
          </EcholChannelLine>
        )
      }
    }
  }
  const rowList = (rows: readonly EcholChannelTimelineRow[]) =>
    rows.map((row) => <div key={row.key}>{draw(row)}</div>)
  // One block, so the transcript column's gap between rows never splits a run of lines.
  return (
    <div className="pb-2">
      {echolChannelDaySections(echolChannelWithNewLine(room.rows, unreadAfter)).map((section) =>
        section.at === null ? (
          <div key={section.key}>{rowList(section.rows)}</div>
        ) : (
          <EcholChannelDaySection key={section.key} at={section.at}>
            {rowList(section.rows)}
          </EcholChannelDaySection>
        )
      )}
    </div>
  )
}
