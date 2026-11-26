// The main pane for one channel: Slack's header and tabs, with its threads in a flyout beside it.
import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useBotGroups } from '@/lib/bot-group-list'
import { hasListedLocalBotGroups } from '@/lib/bot-group-catalog-snapshot'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import { EcholCanvas, useEcholCanvasAvailable } from './EcholCanvas'
import { EcholChannelHeader } from './EcholChannelHeader'
import { EcholChannelRoom } from './EcholChannelRoom'
import { EcholChannelSettingsDialog } from './EcholChannelSettingsDialog'
import { EcholChannelThreads } from './EcholChannelThreads'
import { EcholDetailsDialog, type EcholDetailsSection } from './EcholDetailsDialog'
import { EcholOwnerProfileDialog } from './EcholOwnerProfileDialog'
import { EcholPinnedPanel } from './EcholPinnedPanel'
import { useEcholChannelTab } from './echol-header-memory'
import { useEcholRoster } from './echol-header-roster'
import { openEchol } from './echol-navigation'
import { useEcholPins } from './echol-pins-store'
import { useEcholChannel } from './use-echol-channels'

function EcholChannelNotice({
  text,
  action
}: {
  text: string
  action?: { label: string; run: () => void }
}): React.JSX.Element {
  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="text-sm text-muted-foreground">{text}</p>
      {action ? (
        <Button variant="outline" size="sm" onClick={action.run}>
          {action.label}
        </Button>
      ) : null}
    </div>
  )
}

export function EcholChannelView({
  channelId,
  threadId
}: {
  channelId: string
  threadId: string | null
}): React.JSX.Element | null {
  const t = useTranslate()
  const channel = useEcholChannel(channelId)
  const groups = useBotGroups()
  // The channel list can lag the group list; the group alone is enough to draw the room.
  const group = channel?.group ?? groups.find((candidate) => candidate.id === channelId)
  if (!group) {
    return hasListedLocalBotGroups() ? (
      <EcholChannelNotice
        text={t('echol.channel.gone', 'This channel no longer exists.')}
        action={{ label: t('echol.channel.backToEchol', 'Back to Echol'), run: () => openEchol() }}
      />
    ) : (
      <EcholChannelNotice text={t('echol.channel.loadingChannel', 'Loading channel…')} />
    )
  }
  return (
    <EcholChannelLayout channelId={channelId} threadId={threadId} channel={channel} group={group} />
  )
}

function EcholChannelLayout({
  channelId,
  threadId,
  channel,
  group
}: {
  channelId: string
  threadId: string | null
  channel: EcholChannelSummary | null
  group: BotGroup
}): React.JSX.Element {
  const name = channel?.name ?? group.name
  const roster = useEcholRoster(group)
  const pinCount = useEcholPins(channelId).length
  const canvasAvailable = useEcholCanvasAvailable(channelId)
  const [savedTab, setTab] = useEcholChannelTab(channelId)
  const tab = savedTab === 'canvas' && !canvasAvailable ? 'messages' : savedTab
  const [threadsOpen, setThreadsOpen] = useState(threadId !== null)
  // A thread opened from anywhere (switcher, alerts, a pin) shows in the flyout.
  const flyoutOpen = threadsOpen || threadId !== null
  const [details, setDetails] = useState<EcholDetailsSection | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const closeFlyout = () => {
    setThreadsOpen(false)
    if (threadId !== null) {
      openEchol(channelId)
    }
  }
  const openSettings = () => {
    setDetails(null)
    setSettingsOpen(true)
  }
  const openThread = (id: string) => {
    setDetails(null)
    setThreadsOpen(true)
    openEchol(channelId, id)
  }
  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col bg-background">
      <EcholChannelHeader
        channelId={channelId}
        name={name}
        topic={channel?.topic ?? null}
        group={group}
        channel={channel}
        roster={roster}
        canvasAvailable={canvasAvailable}
        pinCount={pinCount}
        tab={tab}
        onTabChange={setTab}
        threadsOpen={flyoutOpen}
        onToggleThreads={() => (flyoutOpen ? closeFlyout() : setThreadsOpen(true))}
        onOpenDetails={setDetails}
        onOpenSettings={openSettings}
        onOpenProfile={() => setProfileOpen(true)}
      />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Kept mounted so the room keeps its transcript and scroll across tabs. */}
          <div className={cn('flex min-h-0 flex-1 flex-col', tab !== 'messages' && 'hidden')}>
            <EcholChannelRoom
              key={group.id}
              channelId={channelId}
              channelName={name}
              roomGroup={group}
              threadId={undefined}
              channelLatestAt={channel?.latest?.at ?? group.latest?.at ?? null}
              ownsInput={threadId === null}
            />
          </div>
          {tab === 'canvas' ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <EcholCanvas channelId={channelId} />
            </div>
          ) : null}
          {tab === 'pins' ? (
            <EcholPinnedPanel channelId={channelId} onOpenThread={openThread} />
          ) : null}
        </div>
        {flyoutOpen ? (
          <EcholChannelThreads
            channelId={channelId}
            group={group}
            name={name}
            threadId={threadId}
            onClose={closeFlyout}
          />
        ) : null}
      </div>
      <EcholDetailsDialog
        section={details}
        onSectionChange={setDetails}
        name={name}
        group={group}
        channel={channel}
        roster={roster}
        onClose={() => setDetails(null)}
        onOpenSettings={openSettings}
        onOpenThread={openThread}
      />
      <EcholChannelSettingsDialog
        channelId={channelId}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
      <EcholOwnerProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    </div>
  )
}
