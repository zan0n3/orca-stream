import { useState } from 'react'
import { ListTree, Reply } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import { EcholChannelDayRule, EcholChannelLine, EcholChannelOwnerAvatar } from './EcholChannelLine'
import type { EcholChannelTimelineRow } from './echol-channel-timeline'
import type { EcholChannelRoomState } from './use-echol-channel-room'
import { EcholPinButton } from './EcholPinButton'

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
  tabId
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
}): React.JSX.Element {
  const t = useTranslate()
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
        return <EcholChannelDayRule at={row.at} />
      case 'peer':
        return (
          <div className="py-1">
            <BotGroupPeerRequestLine message={row.message} />
          </div>
        )
      case 'remote':
        return (
          <div className="px-2 py-2">
            <BotGroupRemoteAsk ask={row.ask} />
          </div>
        )
      case 'turn':
        return <div className="px-2 py-2">{turnCard(row.turn)}</div>
      case 'post':
        return (
          <EcholChannelLine
            avatar={<EcholChannelOwnerAvatar />}
            name={t('echol.channel.you', 'You')}
            at={row.at}
            continued={row.continued}
            messageId={row.message.text ? row.message.id : undefined}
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
            avatar={<BotAvatar bot={turnBot(group.hostId, row.turn)} className="size-8" />}
            name={row.turn.botName}
            at={row.reply.at}
            continued={row.continued && !open}
            messageId={`${row.turn.operationId}:echol-reply`}
            actions={
              <>
                <EcholPinButton
                  channelId={channelId}
                  threadId={threadId ?? null}
                  message={{
                    authorName: row.turn.botName,
                    botId: row.turn.botId,
                    text: row.reply.text,
                    at: row.reply.at
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={
                    open
                      ? t('echol.channel.hideWork', 'Hide work')
                      : t('echol.channel.showWork', 'Show work')
                  }
                  aria-pressed={open}
                  onClick={() => toggle(row.turn.operationId)}
                >
                  <ListTree className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('bots.groups.replyToValue', 'Reply to {{value0}}', {
                    value0: row.turn.botName
                  })}
                  onClick={() => room.reply(row.turn.botId)}
                >
                  <Reply className="size-3.5" />
                </Button>
              </>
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
  // One block, so the transcript column's gap between rows never splits a run of lines.
  return (
    <div>
      {room.rows.map((row) => (
        <div key={row.key}>{draw(row)}</div>
      ))}
    </div>
  )
}
