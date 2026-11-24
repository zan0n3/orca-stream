import React, { useState } from 'react'
import { MessageSquare, MonitorPlay, Music, Volume2, Youtube } from 'lucide-react'
import { useAppStore } from '@/store'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { translate } from '@/i18n/i18n'
import { normalizeTwitchChannel } from '../../../../shared/twitch-chat-channel'
import StreamAudioPanel from '../right-sidebar/StreamAudioPanel'
import SunoPanel from '../right-sidebar/SunoPanel'
import { StreamDeskChatTab } from './StreamDeskChatTab'
import { StreamDeskHeader } from './StreamDeskHeader'
import { StreamDeskPreviewTab } from './StreamDeskPreviewTab'
import { StreamDeskYouTubeTab } from './StreamDeskYouTubeTab'
import { useNow, useStreamDeskDashboard } from './use-stream-desk-data'
import { useYouTubeChat } from './use-youtube-chat'

const STREAM_DESK_TABS = ['chat', 'youtube', 'suno', 'audio', 'stream'] as const
type StreamDeskTab = (typeof STREAM_DESK_TABS)[number]
const TAB_STORAGE_KEY = 'orca.streamDesk.tab'

function readStoredTab(): StreamDeskTab {
  try {
    const stored = localStorage.getItem(TAB_STORAGE_KEY)
    return STREAM_DESK_TABS.find((tab) => tab === stored) ?? 'chat'
  } catch {
    return 'chat'
  }
}

/** The stream desk window: Twitch + YouTube chat, Suno, the OBS mixer and a preview of what viewers see. */
export function StreamDeskRoot(): React.JSX.Element {
  const [tab, setTab] = useState<StreamDeskTab>(readStoredTab)
  const dashboard = useStreamDeskDashboard()
  const now = useNow()
  // Why here: YouTube messages must keep flowing into the Chat tab while another tab is open.
  const youtube = useYouTubeChat()
  const rawChannel = useAppStore((s) => s.settings?.twitchChatChannel ?? '')
  const channel = dashboard?.stats?.channel ?? normalizeTwitchChannel(rawChannel) ?? ''
  const selectTab = (value: string): void => {
    const next = STREAM_DESK_TABS.find((entry) => entry === value) ?? 'chat'
    setTab(next)
    try {
      localStorage.setItem(TAB_STORAGE_KEY, next)
    } catch {
      // Storage can be unavailable; the tab just resets next launch.
    }
  }
  return (
    <div className="flex h-screen min-h-0 flex-col bg-background text-foreground">
      <StreamDeskHeader stats={dashboard?.stats ?? null} channel={channel} now={now} />
      <div className="flex shrink-0 items-center border-b border-border px-4 py-1">
        <Tabs value={tab} onValueChange={selectTab}>
          <TabsList variant="line" className="h-9">
            <TabsTrigger value="chat">
              <MessageSquare />
              {translate('auto.components.streamDesk.tabChat', 'Chat')}
            </TabsTrigger>
            <TabsTrigger value="youtube">
              <Youtube />
              {translate('auto.components.streamDesk.tabYouTube', 'YouTube')}
            </TabsTrigger>
            <TabsTrigger value="suno">
              <Music />
              {translate('auto.components.streamDesk.tabSuno', 'Suno')}
            </TabsTrigger>
            <TabsTrigger value="audio">
              <Volume2 />
              {translate('auto.components.streamDesk.tabAudio', 'Audio')}
            </TabsTrigger>
            <TabsTrigger value="stream">
              <MonitorPlay />
              {translate('auto.components.streamDesk.tabStream', 'Stream')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <main className="min-h-0 flex-1">
        {tab === 'chat' ? (
          <StreamDeskChatTab dashboard={dashboard} now={now} youtubeMessages={youtube.messages} />
        ) : tab === 'youtube' ? (
          <StreamDeskYouTubeTab state={youtube.state} />
        ) : tab === 'suno' ? (
          <div className="mx-auto h-full max-w-3xl">
            <SunoPanel />
          </div>
        ) : tab === 'audio' ? (
          <div className="mx-auto h-full max-w-3xl">
            <StreamAudioPanel />
          </div>
        ) : (
          <div className="mx-auto h-full max-w-5xl">
            <StreamDeskPreviewTab now={now} />
          </div>
        )}
      </main>
    </div>
  )
}
