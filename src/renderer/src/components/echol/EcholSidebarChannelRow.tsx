import React from 'react'
import { AtSign, Hash, Star } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import { openEchol } from './echol-navigation'
import {
  ECHOL_SIDEBAR_IDLE_ROW_CLASS,
  ECHOL_SIDEBAR_ROW_CLASS,
  ECHOL_SIDEBAR_SELECTED_ROW_CLASS
} from './echol-sidebar-row-classes'

/** A `# name` row: bold while unread, dim while muted, a pill when the owner was mentioned. */
export function EcholSidebarChannelRow({
  channel,
  selected,
  mentioned
}: {
  channel: EcholChannelSummary
  selected: boolean
  mentioned: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const unread = channel.unread && !channel.muted
  return (
    <li>
      <button
        type="button"
        aria-current={selected ? 'page' : undefined}
        data-current={selected ? 'true' : undefined}
        onClick={() => openEchol(channel.id)}
        className={cn(
          ECHOL_SIDEBAR_ROW_CLASS,
          selected ? ECHOL_SIDEBAR_SELECTED_ROW_CLASS : ECHOL_SIDEBAR_IDLE_ROW_CLASS,
          unread && !selected && 'font-semibold text-worktree-sidebar-foreground',
          channel.muted && !selected && 'opacity-50'
        )}
      >
        <Hash className="size-3.5 shrink-0 opacity-70" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{channel.name}</span>
        {channel.starred ? (
          <Star
            className="size-3 shrink-0 fill-current opacity-60"
            aria-label={t('echol.shell.starred', 'Starred')}
          />
        ) : null}
        {mentioned ? (
          <span
            role="img"
            aria-label={t('echol.sidebar.mentioned', 'Mentions you')}
            className={cn(
              'flex h-4 min-w-5 shrink-0 items-center justify-center rounded-full px-1',
              selected
                ? 'bg-theme-accent-foreground text-theme-accent-fill'
                : 'bg-primary text-primary-foreground'
            )}
          >
            <AtSign className="size-2.5" strokeWidth={2.75} aria-hidden />
          </span>
        ) : unread ? (
          <span className="sr-only">{t('echol.shell.unread', 'Unread')}</span>
        ) : null}
      </button>
    </li>
  )
}
