import { useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { refreshBotHostGroups } from '@/lib/bot-group-list'
import { cn } from '@/lib/class-names'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { botErrorMessage } from '../bots/bot-presentation'
import { openEchol } from './echol-navigation'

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

function ThreadRow({
  current,
  title,
  detail,
  onSelect
}: {
  current: boolean
  title: string
  detail: string | null
  onSelect: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-current={current ? 'true' : undefined}
      aria-current={current ? 'page' : undefined}
      onClick={onSelect}
      className={cn(
        'flex w-full min-w-0 flex-col items-start rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
        current && 'bg-accent'
      )}
    >
      <span className="w-full truncate text-sm text-foreground">{title}</span>
      {detail ? <span className="text-xs text-muted-foreground">{detail}</span> : null}
    </button>
  )
}

/** The channel's threads, newest first, under the channel's own room. */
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
  threadId: string | null
  onClose: () => void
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
    <aside
      aria-label={t('echol.channel.threads', 'Threads')}
      className="flex w-64 shrink-0 flex-col border-l border-border bg-background"
    >
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border pr-2 pl-4">
        <h2 className="flex-1 text-sm font-semibold text-foreground">
          {t('echol.channel.threads', 'Threads')}
        </h2>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('echol.channel.closeThreads', 'Close threads')}
          onClick={onClose}
        >
          <X className="size-3.5" />
        </Button>
      </div>
      <nav className="scrollbar-sleek min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
        <ThreadRow
          current={threadId === null}
          title={`# ${name}`}
          detail={t('echol.channel.mainRoom', 'Channel')}
          onSelect={() => openEchol(channelId)}
        />
        {threads.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted-foreground">
            {t(
              'echol.channel.noThreads',
              'No threads yet. A thread starts every bot on a fresh session.'
            )}
          </p>
        ) : (
          threads.map((thread) => (
            <ThreadRow
              key={thread.id}
              current={thread.id === threadId}
              title={thread.title ?? t('echol.channel.untitledThread', 'New thread')}
              detail={started.format(new Date(thread.createdAt))}
              onSelect={() => openEchol(channelId, thread.id)}
            />
          ))
        )}
      </nav>
      <div className="shrink-0 border-t border-border p-2">
        <Button variant="outline" size="sm" className="w-full" disabled={starting} onClick={start}>
          {starting ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          {t('echol.channel.newThread', 'New thread')}
        </Button>
      </div>
    </aside>
  )
}
