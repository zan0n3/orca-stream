// Slack's thread flyout: the channel's threads, or one thread's room, beside the channel itself.
import { useState } from 'react'
import { ArrowLeft, Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { refreshBotHostGroups } from '@/lib/bot-group-list'
import { cn } from '@/lib/class-names'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { botErrorMessage } from '../bots/bot-presentation'
import { EcholChannelRoom } from './EcholChannelRoom'
import { EcholHeaderFlyoutResizeHandle } from './EcholHeaderFlyoutResizeHandle'
import { openEchol } from './echol-navigation'
import {
  ECHOL_FLYOUT_MAX_WIDTH,
  ECHOL_FLYOUT_MIN_WIDTH,
  useEcholFlyoutWidth
} from './echol-header-memory'

// The channel keeps at least this much beside the flyout.
const MAIN_PANE_MIN_WIDTH = 360

/** Starts a thread (every member on a fresh session) and opens it once the group list has it. */
async function startEcholThread(channelId: string, group: BotGroup): Promise<void> {
  const { threadId } = await callBotGroupRpc<{ group: BotGroup; threadId: string }>(
    group,
    'bots.groups.newThread',
    { groupId: group.id }
  )
  await refreshBotHostGroups(group.hostId)
  openEchol(channelId, threadId)
}

export function EcholChannelThreads({
  channelId,
  group,
  name,
  threadId,
  onClose
}: {
  channelId: string
  group: BotGroup
  name: string
  /** The thread shown in the flyout; null lists them all. */
  threadId: string | null
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [width, setWidth] = useEcholFlyoutWidth()
  const { containerRef, isResizing, onResizeStart } = useSidebarResize<HTMLElement>({
    isOpen: true,
    width,
    minWidth: ECHOL_FLYOUT_MIN_WIDTH,
    maxWidth: ECHOL_FLYOUT_MAX_WIDTH,
    deltaSign: -1,
    setWidth,
    measureMaxSize: (container) =>
      Math.max(
        ECHOL_FLYOUT_MIN_WIDTH,
        Math.min(
          ECHOL_FLYOUT_MAX_WIDTH,
          (container.parentElement?.clientWidth ?? 0) - MAIN_PANE_MIN_WIDTH
        )
      )
  })
  const thread = threadId === null ? null : group.threads?.find((entry) => entry.id === threadId)
  const title =
    threadId === null ? t('echol.channel.threads', 'Threads') : t('echol.header.thread', 'Thread')
  return (
    <aside
      ref={containerRef}
      aria-label={title}
      className="relative flex min-h-0 shrink-0 flex-col border-l border-border bg-background"
    >
      <EcholHeaderFlyoutResizeHandle isResizing={isResizing} onResizeStart={onResizeStart} />
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border pr-2 pl-2">
        {threadId !== null ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t('echol.header.allThreads', 'All threads')}
            onClick={() => openEchol(channelId)}
          >
            <ArrowLeft className="size-3.5" />
          </Button>
        ) : null}
        <div className="flex min-w-0 flex-1 items-baseline gap-2 pl-2">
          <h2 className="shrink-0 text-sm font-semibold text-foreground">{title}</h2>
          <span className="truncate text-xs text-muted-foreground">
            {thread
              ? (thread.title ?? t('echol.channel.untitledThread', 'New thread'))
              : `# ${name}`}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('echol.channel.closeThreads', 'Close threads')}
          onClick={onClose}
        >
          <X className="size-3.5" />
        </Button>
      </div>
      {threadId === null ? (
        <EcholThreadList channelId={channelId} group={group} />
      ) : thread ? (
        <EcholChannelRoom
          // A room's transcript, sessions and scroll belong to it alone.
          key={`${group.id}:${thread.id}`}
          channelId={channelId}
          channelName={name}
          roomGroup={group}
          threadId={thread.id}
          channelLatestAt={null}
        />
      ) : (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          {t('echol.channel.threadGone', 'This thread is no longer in the channel.')}
        </p>
      )}
    </aside>
  )
}

function EcholThreadList({
  channelId,
  group
}: {
  channelId: string
  group: BotGroup
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [starting, setStarting] = useState(false)
  const started = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
  const threads = (group.threads ?? []).toSorted((left, right) => right.createdAt - left.createdAt)
  const start = () => {
    setStarting(true)
    void startEcholThread(channelId, group)
      .catch((error: unknown) => toast.error(botErrorMessage(error)))
      .then(() => setStarting(false))
  }
  return (
    <>
      <nav className="scrollbar-sleek min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
        {threads.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted-foreground">
            {t(
              'echol.channel.noThreads',
              'No threads yet. A thread starts every bot on a fresh session.'
            )}
          </p>
        ) : (
          threads.map((thread) => (
            <button
              key={thread.id}
              type="button"
              onClick={() => openEchol(channelId, thread.id)}
              className={cn(
                'flex w-full min-w-0 flex-col items-start rounded-md px-3 py-2 text-left hover:bg-accent',
                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset'
              )}
            >
              <span className="w-full truncate text-sm font-medium text-foreground">
                {thread.title ?? t('echol.channel.untitledThread', 'New thread')}
              </span>
              <span className="text-xs text-muted-foreground">
                {started.format(new Date(thread.createdAt))}
              </span>
            </button>
          ))
        )}
      </nav>
      <div className="shrink-0 border-t border-border p-2">
        <Button variant="outline" size="sm" className="w-full" disabled={starting} onClick={start}>
          {starting ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          {t('echol.channel.newThread', 'New thread')}
        </Button>
      </div>
    </>
  )
}
