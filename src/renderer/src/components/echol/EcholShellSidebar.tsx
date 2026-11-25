import React, { useState } from 'react'
import { Hash, Plus, Search, Star } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { Input } from '@/components/ui/input'
import { openBotHomeTab, useBots } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import { BotAvatar } from '../bots/BotAvatar'
import { EcholSearchResults } from './EcholSearchResults'
import { openEchol } from './echol-navigation'

export const ECHOL_SHELL_SIDEBAR_WIDTH = 240

const ROW_CLASS =
  'flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] tracking-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring'
const IDLE_ROW_CLASS =
  'text-worktree-sidebar-foreground/70 hover:bg-worktree-sidebar-foreground/8 hover:text-worktree-sidebar-foreground'
const SELECTED_ROW_CLASS = 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'

function SectionLabel({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2
      id={id}
      className="px-2 pt-3 pb-1 text-2xs font-semibold uppercase tracking-wider text-worktree-sidebar-foreground/50"
    >
      {children}
    </h2>
  )
}

function ChannelRow({
  channel,
  selected
}: {
  channel: EcholChannelSummary
  selected: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const emphasized = channel.unread && !channel.muted && !selected
  return (
    <li>
      <button
        type="button"
        aria-current={selected ? 'page' : undefined}
        onClick={() => openEchol(channel.id)}
        className={cn(
          ROW_CLASS,
          selected ? SELECTED_ROW_CLASS : IDLE_ROW_CLASS,
          emphasized && 'font-semibold text-worktree-sidebar-foreground',
          channel.muted && !selected && 'opacity-60'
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
        {channel.unread && !channel.muted ? (
          <span className="sr-only">{t('echol.shell.unread', 'Unread')}</span>
        ) : null}
      </button>
    </li>
  )
}

function BotRow({ bot }: { bot: Bot }): React.JSX.Element {
  return (
    <li>
      <button
        type="button"
        onClick={() => void openBotHomeTab(bot)}
        className={cn(ROW_CLASS, IDLE_ROW_CLASS)}
      >
        <BotAvatar bot={bot} className="size-4 shrink-0 rounded text-3xs" />
        <span className="min-w-0 flex-1 truncate">{bot.name}</span>
      </button>
    </li>
  )
}

/** Echol's own left column: search, channels, then bots. */
export function EcholShellSidebar({
  channels,
  selectedChannelId,
  onAddChannel
}: {
  channels: readonly EcholChannelSummary[]
  selectedChannelId: string | null
  onAddChannel: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const bots = useBots()
  const [query, setQuery] = useState('')
  const searching = query.trim().length > 0
  const searchLabel = t('echol.shell.search', 'Search Echol')

  return (
    <aside
      className="flex min-h-0 shrink-0 flex-col border-r border-worktree-sidebar-border bg-worktree-sidebar text-worktree-sidebar-foreground"
      style={{ width: ECHOL_SHELL_SIDEBAR_WIDTH }}
    >
      <header className="flex h-12 shrink-0 items-center border-b border-worktree-sidebar-divider px-4">
        <h1 className="truncate text-base font-semibold">{t('echol.shell.title', 'Echol')}</h1>
      </header>
      <div className="relative mx-2 mt-2.5 shrink-0">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && query) {
              event.stopPropagation()
              setQuery('')
            }
          }}
          placeholder={searchLabel}
          aria-label={searchLabel}
          density="compact"
          inset="leadingIcon"
        />
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {searching ? (
          <div className="pt-2">
            <EcholSearchResults query={query.trim()} onPicked={() => setQuery('')} />
          </div>
        ) : (
          <>
            <section aria-labelledby="echol-shell-channels">
              <SectionLabel id="echol-shell-channels">
                {t('echol.shell.channels', 'Channels')}
              </SectionLabel>
              <ul className="flex flex-col gap-px">
                {channels.map((channel) => (
                  <ChannelRow
                    key={channel.id}
                    channel={channel}
                    selected={channel.id === selectedChannelId}
                  />
                ))}
                <li>
                  <button
                    type="button"
                    onClick={onAddChannel}
                    className={cn(ROW_CLASS, IDLE_ROW_CLASS)}
                  >
                    <Plus className="size-3.5 shrink-0 opacity-70" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">
                      {t('echol.shell.addChannel', 'Add channel')}
                    </span>
                  </button>
                </li>
              </ul>
            </section>
            {bots.length > 0 ? (
              <section aria-labelledby="echol-shell-bots">
                <SectionLabel id="echol-shell-bots">{t('echol.shell.bots', 'Bots')}</SectionLabel>
                <ul className="flex flex-col gap-px">
                  {bots.map((bot) => (
                    <BotRow key={botRefKey(bot)} bot={bot} />
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </div>
    </aside>
  )
}
