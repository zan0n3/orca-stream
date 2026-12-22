import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { botTarget } from '@/lib/bot-hosts'
import { useOrcaWindowForegroundFocused } from '@/attention/use-orca-window-foreground-focused'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { BotGroupApprovalDock } from '../bots/BotGroupApprovalDock'
import { botGroupPendingPostMessage } from '../bots/bot-group-pending-post'
import { MessageRow } from '../native-chat/messages/rows/NativeChatMessageRow'
import { nativeChatUploadDeliveryNotice } from '../native-chat/session/structured/delivery/structured-agent-session-delivery-notices'
import { BotGroupSessionReader } from '../bots/BotGroupSessionReader'
import { BotGroupTranscriptOwner } from '../bots/BotGroupTranscriptOwner'
import { useBotGroupTranscriptRows } from '../bots/bot-group-transcript-rows'
import { useBotGroupLinkContextFor, type BotGroupRoomLinks } from '../bots/use-bot-group-room-links'
import { NativeChatPaneFileDropSurface } from '../native-chat/attachments/intake/NativeChatPaneFileDropSurface'
import { NativeChatMentionNamesContext } from '../native-chat/native-chat-markdown-mentions'
import { NativeChatSurface, NativeChatSurfaceFindBar } from '../native-chat/NativeChatSurface'
import { NativeChatTranscriptColumn } from '../native-chat/NativeChatTranscriptColumn'
import { NativeChatTranscriptViewport } from '../native-chat/NativeChatTranscriptViewport'
import { useNativeChatSurface } from '../native-chat/use-native-chat-surface'
import { markEcholChannelRead, useEcholChannel } from './use-echol-channels'
import { readEcholMetaMap } from './echol-data-meta-store'
import { EcholComposer } from './EcholComposer'
import { echolChannelLatestAt } from './echol-channel-timeline'
import { EcholChannelTimelineRows, echolChannelOwnerMessage } from './EcholChannelTimelineRows'
import { useEcholChannelRoom } from './use-echol-channel-room'
import { useBotTranscriptFollow } from '../bots/use-bot-transcript-follow'
import type { NativeChatComposerHandle } from '../native-chat/composer/native-chat-composer-types'

/** One room of a channel (the channel itself or one of its threads): its timeline and composer. */
export function EcholChannelRoom({
  channelId,
  roomGroup,
  threadId,
  channelName,
  channelLatestAt,
  ownsInput = true
}: {
  channelId: string
  channelName: string
  /** The group as listed. */
  roomGroup: BotGroup
  threadId: string | undefined
  /** The channel's newest post as listed, which may be past the loaded page. */
  channelLatestAt: number | null
  /** False for the channel while a thread is open beside it, so one room owns input and find. */
  ownsInput?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  // Echol is a page, not a tab: one stable id per room scopes its chat surface and file links.
  const tabId = `echol:${threadId ?? roomGroup.id}`
  const composerRef = useRef<NativeChatComposerHandle>(null)
  const room = useEcholChannelRoom({ roomGroup, threadId, tabId, composerRef })
  const { group, rows, copyRows, roomContext, fileContexts, stop, sends } = room
  const follow = useBotTranscriptFollow({
    rows: copyRows,
    itemCount: rows.length,
    isWorking: room.working,
    isVisible: true
  })
  const {
    scrollRef,
    contentRef,
    scrollerProps,
    toolRunScroll,
    forwardedGesture,
    showJump,
    jumpToLatest,
    transcriptRef,
    scrollMessageToTop
  } = follow
  const { sessions, reply, posting: pendingPosts } = room
  const pendingRow =
    pendingPosts.pendingPost &&
    !room.messages.some((message) => message.id === pendingPosts.pendingPost?.id)
      ? pendingPosts.pendingPost
      : null
  const lines = useMemo(
    () => ({ rows, group, fileContexts, roomContext, sessions, copyRows, stop, reply }),
    [rows, group, fileContexts, roomContext, sessions, copyRows, stop, reply]
  )
  useEffect(() => {
    if (sends > 0) {
      jumpToLatest()
    }
  }, [sends, jumpToLatest])
  const copyLines = useMemo(
    () =>
      rows.flatMap((row): NativeChatMessage[] =>
        row.kind === 'post' && row.message.text
          ? [echolChannelOwnerMessage(row.message)]
          : row.kind === 'reply'
            ? [
                {
                  id: `${row.turn.operationId}:echol-reply`,
                  role: 'assistant',
                  blocks: [{ type: 'text', text: row.reply.text }],
                  timestamp: row.reply.at,
                  source: 'transcript'
                }
              ]
            : []
      ),
    [rows]
  )
  useBotGroupTranscriptRows(copyRows, 'echol-lines', copyLines)

  const channel = useEcholChannel(channelId)
  // Read once on open: marking the channel read below must not move the "New" line.
  const [unreadAfter] = useState(() =>
    threadId === undefined && channel?.unread
      ? (readEcholMetaMap()[channelId]?.lastReadAt ?? null)
      : null
  )
  const focused = useOrcaWindowForegroundFocused(true)
  const roomLatest = echolChannelLatestAt(rows)
  const latestAt =
    threadId === undefined && channelLatestAt !== null
      ? Math.max(channelLatestAt, roomLatest ?? 0)
      : roomLatest
  useEffect(() => {
    if (focused && room.loaded && latestAt !== null) {
      markEcholChannelRead(channelId, latestAt)
    }
  }, [focused, room.loaded, channelId, latestAt])

  const baseComposerRoom = room.composer.room
  const composerRoom = useMemo(
    () =>
      baseComposerRoom && {
        ...baseComposerRoom,
        placeholder:
          threadId === undefined
            ? t('echol.composer.placeholder', 'Message #{{name}}', { name: channelName })
            : t('echol.composer.threadPlaceholder', 'Reply in thread…')
      },
    [baseComposerRoom, channelName, threadId, t]
  )

  const roomLinkContext = roomContext?.fileLinkContext ?? null
  const linkContextFor = useBotGroupLinkContextFor(fileContexts, roomLinkContext)
  const surface = useNativeChatSurface({
    tabId,
    sessionId: `bot-group:${room.roomId}`,
    isVisible: true,
    isFocusedGroup: ownsInput,
    composerRef,
    transcriptRef,
    fileLinkContext: roomLinkContext,
    composerReady: true,
    conversationShown: room.messages.length > 0,
    menu: { showTerminalPaneActions: false, fileLinkContext: linkContextFor },
    sessionHistory: 'workspace'
  })
  const { onLinkClick } = surface
  const roomLinks = useMemo<BotGroupRoomLinks>(
    () => ({ onLinkClick, request: surface.requestLinkActions, rootRef: surface.rootRef }),
    [onLinkClick, surface.requestLinkActions, surface.rootRef]
  )
  return (
    <NativeChatPaneFileDropSurface className="relative flex h-full min-h-0 w-full min-w-0">
      <NativeChatSurface
        surface={surface}
        working={room.working}
        data-echol-channel={channelId}
        data-bot-group={group.id}
      >
        {/* Slack's full-width transcript and composer, whatever the chat width setting. */}
        <div className="contents [--chat-content-max-width:none]">
          {room.readers.map((reader) => (
            <BotGroupSessionReader
              key={reader.sessionId}
              target={botTarget(group)}
              turn={reader}
              visible
              report={room.report}
            />
          ))}
          <NativeChatMentionNamesContext.Provider value={room.composer.mentionNames}>
            <NativeChatTranscriptViewport
              scrollRef={scrollRef}
              scrollerProps={scrollerProps}
              toolRunScroll={toolRunScroll}
              forwardedGesture={forwardedGesture}
              showJump={showJump}
              onJump={jumpToLatest}
              overlays={<NativeChatSurfaceFindBar surface={surface} isVisible />}
            >
              <BotGroupTranscriptOwner
                context={roomContext}
                sessionId={null}
                tabId={tabId}
                isVisible
              >
                <NativeChatTranscriptColumn ref={contentRef} className="px-0 pt-2 pb-4">
                  {room.hasEarlier ? (
                    <div className="flex justify-center py-2">
                      <Button variant="ghost" size="sm" onClick={room.loadEarlier}>
                        {t('bots.groups.loadEarlierMessages', 'Load earlier messages')}
                      </Button>
                    </div>
                  ) : null}
                  {!room.loaded ? (
                    <p className="py-12 text-center text-sm text-chat-foreground-faint">
                      {t('echol.channel.loading', 'Loading messages…')}
                    </p>
                  ) : room.messages.length === 0 && !pendingRow ? (
                    <p className="py-12 text-center text-sm text-chat-foreground-faint">
                      {t('echol.channel.empty', 'Say hi: @mention a bot to ask it something')}
                    </p>
                  ) : (
                    <EcholChannelTimelineRows
                      channelId={channelId}
                      threadId={threadId}
                      room={lines}
                      scrollMessageToTop={scrollMessageToTop}
                      roomLinks={roomLinks}
                      tabId={tabId}
                      unreadAfter={unreadAfter}
                    />
                  )}
                  {room.loaded && pendingRow ? (
                    <div className="px-5">
                      <MessageRow
                        message={botGroupPendingPostMessage(pendingRow)}
                        expandSignal={false}
                        structuredAttachments
                        runtimeContext={roomContext?.runtimeContext ?? null}
                        onScrollMessageToTop={scrollMessageToTop}
                        deliveryNotice={
                          nativeChatUploadDeliveryNotice({
                            uploadState: pendingRow.upload,
                            stalled: pendingRow.stalled,
                            onRetry: pendingPosts.retryPendingPost,
                            onDismiss: pendingPosts.discardPendingPost
                          }) ?? { sending: true }
                        }
                      />
                    </div>
                  ) : null}
                </NativeChatTranscriptColumn>
              </BotGroupTranscriptOwner>
            </NativeChatTranscriptViewport>
          </NativeChatMentionNamesContext.Provider>
          <BotGroupApprovalDock
            group={group}
            messages={room.posts}
            sessions={room.sessions}
            bots={room.composer.localBots}
            post={pendingPosts.post}
            isPosting={pendingPosts.pendingPost !== null}
            onError={room.setError}
          />
          <EcholComposer
            composerRef={composerRef}
            terminalTabId={tabId}
            paneKey={room.draftScope}
            draftScopeKey={room.draftScope}
            targetPtyId={null}
            agent={room.agent}
            structuredTransport={pendingPosts.transport}
            room={composerRoom}
            isWorking={room.working}
            canSend
            onStop={() => stop()}
            notices={room.notices}
          />
        </div>
      </NativeChatSurface>
    </NativeChatPaneFileDropSurface>
  )
}
