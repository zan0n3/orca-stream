import React, { useMemo, useState } from 'react'
import { Hash } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { EcholChannelView } from './EcholChannelView'
import { EcholCreateChannelDialog } from './EcholCreateChannelDialog'
import { EcholOwnerProfileDialog } from './EcholOwnerProfileDialog'
import { EcholShellSidebar } from './EcholShellSidebar'
import { EcholSidebarResizeHandle } from './EcholSidebarResizeHandle'
import { orderEcholChannels } from './echol-shell-channel-order'
import { openEchol, useEcholSelection } from './echol-navigation'
import { useEcholChannels } from './use-echol-channels'
import {
  ECHOL_SIDEBAR_MAX_WIDTH,
  ECHOL_SIDEBAR_MIN_WIDTH,
  useEcholSidebarWidth
} from './echol-sidebar-layout-storage'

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

/** Echol: Slack-style channels over bot groups, with the bots beside them: a resizable sidebar
 *  on the sidebar surface, and the channel filling the rest. */
export default function EcholPage(): React.JSX.Element {
  const t = useTranslate()
  const { channels, ready } = useEcholChannels()
  const selection = useEcholSelection()
  const [creating, setCreating] = useState(false)
  const [editingProfile, setEditingProfile] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useEcholSidebarWidth()
  const { containerRef, isResizing, onResizeStart } = useSidebarResize<HTMLElement>({
    isOpen: true,
    width: sidebarWidth,
    minWidth: ECHOL_SIDEBAR_MIN_WIDTH,
    maxWidth: ECHOL_SIDEBAR_MAX_WIDTH,
    deltaSign: 1,
    setWidth: setSidebarWidth
  })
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
      <aside
        ref={containerRef}
        aria-label={t('echol.sidebar.label', 'Channels and direct messages')}
        className="relative flex min-h-0 shrink-0 flex-col border-r border-worktree-sidebar-border bg-worktree-sidebar"
        style={{ width: sidebarWidth }}
      >
        <EcholShellSidebar
          channels={ordered}
          selectedChannelId={channelId}
          onAddChannel={() => setCreating(true)}
          onEditProfile={() => setEditingProfile(true)}
        />
        <EcholSidebarResizeHandle resizing={isResizing} onResizeStart={onResizeStart} />
      </aside>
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
      <EcholOwnerProfileDialog open={editingProfile} onOpenChange={setEditingProfile} />
    </main>
  )
}
