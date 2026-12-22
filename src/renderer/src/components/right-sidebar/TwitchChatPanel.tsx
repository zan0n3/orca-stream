import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { normalizeTwitchChannel } from '../../../../shared/twitch-chat-channel'
import type {
  TwitchChatConnectionStatus,
  TwitchChatMessage
} from '../../../../shared/twitch-chat-types'
import type { YouTubeChatMessage } from '../../../../shared/youtube-live-chat'
import { mergeChatFeed } from './chat-feed-merge'
import { useTwitchChatSnapshot } from './use-twitch-chat-snapshot'
import { TwitchChatComposer } from './TwitchChatComposer'
import { useTwitchChatAuth } from './use-twitch-chat-auth'

// Why: within this many px of the bottom still counts as "following" so sub-pixel scroll drift doesn't unstick.
const STICK_TO_BOTTOM_THRESHOLD_PX = 24

export function statusLabel(status: TwitchChatConnectionStatus): string {
  switch (status) {
    case 'connected':
      return translate('auto.components.right.sidebar.TwitchChatPanel.connected', 'Connected')
    case 'reconnecting':
      return translate(
        'auto.components.right.sidebar.TwitchChatPanel.reconnecting',
        'Reconnecting…'
      )
    case 'connecting':
      return translate('auto.components.right.sidebar.TwitchChatPanel.connecting', 'Connecting…')
    case 'disabled':
      return translate('auto.components.right.sidebar.TwitchChatPanel.disconnected', 'Disconnected')
  }
}

const TwitchChatMessageRow = memo(function TwitchChatMessageRow({
  message,
  renderName
}: {
  message: TwitchChatMessage
  renderName?: (message: TwitchChatMessage) => React.ReactNode
}): React.JSX.Element {
  useUiLanguageRevision()
  const name = renderName ? (
    renderName(message)
  ) : (
    <span className="font-semibold">{message.displayName}</span>
  )
  if (message.isAction) {
    return (
      <p className="break-words text-[13px] leading-snug italic text-muted-foreground">
        {name} {message.text}
      </p>
    )
  }
  return (
    <p className="break-words text-[13px] leading-snug text-foreground">
      {name}
      <span className="text-muted-foreground">: </span>
      {message.text}
    </p>
  )
})

const YouTubeChatMessageRow = memo(function YouTubeChatMessageRow({
  message
}: {
  message: YouTubeChatMessage
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <p className="break-words text-[13px] leading-snug text-foreground">
      <span className="mr-1.5 inline-block rounded border border-destructive px-1 align-[1px] text-[10px] leading-tight font-bold text-destructive">
        {t('auto.components.right.sidebar.TwitchChatPanel.youtubeBadge', 'YT')}
      </span>
      <span className="font-semibold">{message.author}</span>
      <span className="text-muted-foreground">: </span>
      {message.paidAmount ? (
        <span className="font-semibold text-status-success">{message.paidAmount} </span>
      ) : null}
      {message.text}
    </p>
  )
})

/** Chat tab of the Orca Stream panel; channel status and stream controls sit above the tabs. */
export default function TwitchChatPanel({
  messageActions,
  renderName,
  youtubeMessages
}: {
  /** Extra controls shown over a Twitch message row on hover (the stream desk's mod tools). */
  messageActions?: (message: TwitchChatMessage) => React.ReactNode
  /** Replaces a Twitch message's author name (the stream desk makes it open the mod card). */
  renderName?: (message: TwitchChatMessage) => React.ReactNode
  /** YouTube messages merged into the feed by time (stream desk); they never get Twitch actions. */
  youtubeMessages?: readonly YouTubeChatMessage[]
} = {}): React.JSX.Element {
  const t = useTranslate()
  const rawChannel = useAppStore((s) => s.settings?.twitchChatChannel ?? '')
  const openSettingsTarget = useAppStore((s) => s.openSettingsTarget)
  const openSettingsPage = useAppStore((s) => s.openSettingsPage)
  const snapshot = useTwitchChatSnapshot()
  const auth = useTwitchChatAuth()
  const scrollRef = useRef<HTMLDivElement>(null)
  const followingRef = useRef(true)
  const [following, setFollowing] = useState(true)

  const configuredChannel = normalizeTwitchChannel(rawChannel)
  const messages = useMemo(
    () => (snapshot?.channel === configuredChannel ? snapshot.messages : []),
    [configuredChannel, snapshot]
  )
  const feed = useMemo(
    () => mergeChatFeed(messages, youtubeMessages ?? []),
    [messages, youtubeMessages]
  )
  const status = snapshot?.status ?? 'connecting'

  useEffect(() => {
    if (!followingRef.current) {
      return
    }
    const frame = requestAnimationFrame(() => {
      const element = scrollRef.current
      if (element && followingRef.current) {
        element.scrollTop = element.scrollHeight
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [feed])

  const handleScroll = useCallback(() => {
    const element = scrollRef.current
    if (!element) {
      return
    }
    const atBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight <=
      STICK_TO_BOTTOM_THRESHOLD_PX
    followingRef.current = atBottom
    setFollowing(atBottom)
  }, [])

  const jumpToLatest = useCallback(() => {
    const element = scrollRef.current
    if (element) {
      element.scrollTop = element.scrollHeight
    }
    followingRef.current = true
    setFollowing(true)
  }, [])

  const openChannelSettings = useCallback(() => {
    openSettingsTarget({
      pane: 'experimental',
      repoId: null,
      sectionId: 'experimental-twitch-chat'
    })
    openSettingsPage()
  }, [openSettingsPage, openSettingsTarget])

  if (!configuredChannel) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-4 text-center text-muted-foreground">
        <MessageSquare className="mb-3 size-7 opacity-50" />
        <p className="text-sm font-medium">
          {t('auto.components.right.sidebar.TwitchChatPanel.noChannel', 'No channel set')}
        </p>
        <p className="mt-1 text-xs">
          {t(
            'auto.components.right.sidebar.TwitchChatPanel.noChannelHint',
            'Choose which Twitch channel’s chat to show.'
          )}
        </p>
        <Button variant="outline" size="sm" className="mt-3" onClick={openChannelSettings}>
          {t('auto.components.right.sidebar.TwitchChatPanel.setChannel', 'Set channel…')}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="scrollbar-sleek h-full space-y-1 overflow-y-auto px-3 py-2"
          role="log"
          aria-label={t(
            'auto.components.right.sidebar.TwitchChatPanel.logLabel',
            'Twitch chat messages'
          )}
        >
          {feed.length === 0 ? (
            <p className="pt-2 text-center text-xs text-muted-foreground">
              {status === 'connected'
                ? t(
                    'auto.components.right.sidebar.TwitchChatPanel.waiting',
                    'Waiting for messages…'
                  )
                : statusLabel(status)}
            </p>
          ) : (
            feed.map((entry) =>
              entry.platform === 'youtube' ? (
                <YouTubeChatMessageRow key={entry.key} message={entry.message} />
              ) : messageActions ? (
                <div key={entry.key} className="group relative">
                  <TwitchChatMessageRow message={entry.message} renderName={renderName} />
                  {messageActions(entry.message)}
                </div>
              ) : (
                <TwitchChatMessageRow
                  key={entry.key}
                  message={entry.message}
                  renderName={renderName}
                />
              )
            )
          )}
        </div>
        {!following ? (
          <Button
            variant="outline"
            size="xs"
            className="absolute bottom-2 left-1/2 -translate-x-1/2"
            onClick={jumpToLatest}
          >
            {t('auto.components.right.sidebar.TwitchChatPanel.jumpToLatest', 'Jump to latest')}
          </Button>
        ) : null}
      </div>
      <TwitchChatComposer auth={auth} onSignIn={openChannelSettings} />
    </div>
  )
}
