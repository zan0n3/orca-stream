import React, { useState } from 'react'
import { AppWindow, Loader2, MessageSquare, Music, Volume2 } from 'lucide-react'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { normalizeTwitchChannel } from '../../../../shared/twitch-chat-channel'
import { StreamModeButton, StreamModeHookError } from './StreamModeButton'
import { StreamPrivacyButton } from './StreamPrivacyButton'
import StreamAudioPanel from './StreamAudioPanel'
import SunoPanel from './SunoPanel'
import TwitchChatPanel, { statusLabel } from './TwitchChatPanel'
import { useTwitchChatSnapshot } from './use-twitch-chat-snapshot'

type StreamPanelTab = 'chat' | 'suno' | 'audio'

// Why module-level: the sidebar unmounts panels on tab switch; coming back should land on the same tab.
let lastStreamPanelTab: StreamPanelTab = 'chat'

function OpenStreamDeskButton(): React.JSX.Element | null {
  const t = useTranslate()
  const label = t('auto.components.right.sidebar.OrcaStreamPanel.openDesk', 'Open stream desk')
  // Why guard: a renderer hot reload can run before the main process has this API.
  if (!window.api.streamMode.openDesk) {
    return null
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          onClick={() => void window.api.streamMode.openDesk()}
        >
          <AppWindow />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

function StreamControlsBar(): React.JSX.Element {
  const rawChannel = useAppStore((s) => s.settings?.twitchChatChannel ?? '')
  const snapshot = useTwitchChatSnapshot()
  const channel = normalizeTwitchChannel(rawChannel)
  const status = snapshot?.status ?? 'connecting'
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
      <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {channel ? `#${channel}` : ''}
      </span>
      <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
        {channel ? (
          <span className="flex items-center gap-1">
            {status === 'connecting' || status === 'reconnecting' ? (
              <Loader2 className="size-3 animate-spin" />
            ) : null}
            {statusLabel(status)}
          </span>
        ) : null}
        <OpenStreamDeskButton />
        <StreamPrivacyButton />
        <StreamModeButton />
      </span>
    </div>
  )
}

export default function OrcaStreamPanel(): React.JSX.Element {
  const t = useTranslate()
  const [tab, setTab] = useState<StreamPanelTab>(lastStreamPanelTab)
  const selectTab = (value: string): void => {
    const next: StreamPanelTab = value === 'suno' || value === 'audio' ? value : 'chat'
    lastStreamPanelTab = next
    setTab(next)
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center border-b border-border px-3 py-1">
        <Tabs value={tab} onValueChange={selectTab}>
          <TabsList variant="line" className="h-8">
            <TabsTrigger value="chat">
              <MessageSquare />
              {t('auto.components.right.sidebar.OrcaStreamPanel.chat', 'Chat')}
            </TabsTrigger>
            <TabsTrigger value="suno">
              <Music />
              {t('auto.components.right.sidebar.OrcaStreamPanel.suno', 'Suno')}
            </TabsTrigger>
            <TabsTrigger value="audio">
              <Volume2 />
              {t('auto.components.right.sidebar.OrcaStreamPanel.audio', 'Audio')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <StreamControlsBar />
      <StreamModeHookError />
      <div className="min-h-0 flex-1">
        {tab === 'chat' ? (
          <TwitchChatPanel />
        ) : tab === 'suno' ? (
          <SunoPanel />
        ) : (
          <StreamAudioPanel />
        )}
      </div>
    </div>
  )
}
