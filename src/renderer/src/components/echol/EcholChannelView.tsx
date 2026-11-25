// CONTRACT (owner: channel agent). The main pane for one channel, or one of its threads.
import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useBotGroups } from '@/lib/bot-group-list'
import { hasListedLocalBotGroups } from '@/lib/bot-group-catalog-snapshot'
import { EcholChannelHeader } from './EcholChannelHeader'
import { EcholChannelRoom } from './EcholChannelRoom'
import { EcholChannelSettingsDialog } from './EcholChannelSettingsDialog'
import { EcholChannelThreads } from './EcholChannelThreads'
import { openEchol } from './echol-navigation'
import { useEcholChannel } from './use-echol-channels'
import { EcholPinnedPanel } from './EcholPinnedPanel'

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
  const [threadsOpen, setThreadsOpen] = useState(threadId !== null)
  const [pinsOpen, setPinsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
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
  const name = channel?.name ?? group.name
  const thread = threadId === null ? null : group.threads?.find((entry) => entry.id === threadId)
  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col bg-background">
      <EcholChannelHeader
        channelId={channelId}
        name={name}
        topic={channel?.topic ?? null}
        group={group}
        threadTitle={
          thread ? (thread.title ?? t('echol.channel.untitledThread', 'New thread')) : null
        }
        threadsOpen={threadsOpen}
        onToggleThreads={() => {
          setThreadsOpen(!threadsOpen)
          setPinsOpen(false)
        }}
        pinsOpen={pinsOpen}
        onPinsOpenChange={(open) => {
          setPinsOpen(open)
          if (open) {
            setThreadsOpen(false)
          }
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {thread === undefined ? (
            <EcholChannelNotice
              text={t('echol.channel.threadGone', 'This thread is no longer in the channel.')}
              action={{
                label: t('echol.channel.backToChannel', 'Back to #{{name}}', { name }),
                run: () => openEchol(channelId)
              }}
            />
          ) : (
            <EcholChannelRoom
              // A room's transcript, sessions and scroll belong to it alone.
              key={`${group.id}:${thread?.id ?? ''}`}
              channelId={channelId}
              channelName={name}
              roomGroup={group}
              threadId={thread?.id}
              channelLatestAt={channel?.latest?.at ?? group.latest?.at ?? null}
            />
          )}
        </div>
        {threadsOpen ? (
          <EcholChannelThreads
            channelId={channelId}
            group={group}
            name={name}
            threadId={thread?.id ?? null}
            onClose={() => setThreadsOpen(false)}
          />
        ) : null}
        {pinsOpen ? <EcholPinnedPanel channelId={channelId} /> : null}
      </div>
      <EcholChannelSettingsDialog
        channelId={channelId}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </div>
  )
}
