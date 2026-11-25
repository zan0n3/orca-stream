import React, { useMemo, useState } from 'react'
import { Hash } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { EcholChannelView } from './EcholChannelView'
import { EcholCreateChannelDialog } from './EcholCreateChannelDialog'
import { EcholShellSidebar } from './EcholShellSidebar'
import { orderEcholChannels } from './echol-shell-channel-order'
import { openEchol, useEcholSelection } from './echol-navigation'
import { useEcholChannels } from './use-echol-channels'

function EcholShellEmptyState({ onCreate }: { onCreate: () => void }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <Hash className="size-8 text-muted-foreground" aria-hidden />
      <div className="flex max-w-sm flex-col gap-1">
        <h2 className="text-base font-semibold">
          {t('echol.shell.emptyTitle', 'No channels yet')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t(
            'echol.shell.emptyDescription',
            'A channel is a group chat with your bots. Bring the bots you want in, then ask away.'
          )}
        </p>
      </div>
      <Button onClick={onCreate}>
        {t('echol.shell.createFirstChannel', 'Create your first channel')}
      </Button>
    </div>
  )
}

/** Echol: Slack-style channels over bot groups, with the bots beside them. */
export default function EcholPage(): React.JSX.Element {
  const t = useTranslate()
  const { channels, ready } = useEcholChannels()
  const selection = useEcholSelection()
  const [creating, setCreating] = useState(false)
  const ordered = useMemo(() => orderEcholChannels(channels), [channels])

  // A deleted channel's id falls through to the first channel, like opening the page fresh.
  const selectedExists =
    selection.channelId !== null &&
    (!ready || ordered.some((channel) => channel.id === selection.channelId))
  const channelId = selectedExists ? selection.channelId : (ordered[0]?.id ?? null)
  const threadId = selectedExists ? selection.threadId : null

  return (
    <main
      aria-label={t('echol.shell.title', 'Echol')}
      className="relative flex h-full min-h-0 flex-1 bg-background text-foreground"
    >
      <EcholShellSidebar
        channels={ordered}
        selectedChannelId={channelId}
        onAddChannel={() => setCreating(true)}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {channelId ? (
          <EcholChannelView key={channelId} channelId={channelId} threadId={threadId} />
        ) : ready ? (
          <EcholShellEmptyState onCreate={() => setCreating(true)} />
        ) : (
          <div className="flex flex-1 items-center justify-center text-muted-foreground">
            <LoadingSpinner className="size-4" />
          </div>
        )}
      </div>
      <EcholCreateChannelDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(id) => {
          setCreating(false)
          openEchol(id)
        }}
      />
    </main>
  )
}
