import React, { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { Input } from '@/components/ui/input'
import { useBots } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import { EcholSearchResults } from './EcholSearchResults'
import { EcholSidebarChannelRow } from './EcholSidebarChannelRow'
import { EcholSidebarDmRow } from './EcholSidebarDmRow'
import { EcholSidebarSection } from './EcholSidebarSection'
import { EcholSidebarWorkspaceHeader } from './EcholSidebarWorkspaceHeader'
import { echolChannelMentionsOwner } from './echol-sidebar-channel-mention'
import { useEcholSidebarFoldedSections } from './echol-sidebar-layout-storage'
import { ECHOL_SIDEBAR_IDLE_ROW_CLASS, ECHOL_SIDEBAR_ROW_CLASS } from './echol-sidebar-row-classes'
import { openEcholQuickSwitcher } from './echol-switcher-open-state'
import { useEcholOwner } from './echol-owner'

/** Echol's left column, laid out like Slack's: workspace menu, search, channels, then bots as DMs. */
export function EcholShellSidebar({
  channels,
  selectedChannelId,
  onAddChannel,
  onEditProfile
}: {
  channels: readonly EcholChannelSummary[]
  selectedChannelId: string | null
  onAddChannel: () => void
  onEditProfile: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const bots = useBots()
  const owner = useEcholOwner()
  const { folded, toggle } = useEcholSidebarFoldedSections()
  const [query, setQuery] = useState('')
  const searching = query.trim().length > 0
  const searchLabel = t('echol.shell.search', 'Search Echol')
  const addChannelsLabel = t('echol.sidebar.addChannels', 'Add channels')
  const channelsFolded = folded.has('channels')
  const keepWhenFolded = (channel: EcholChannelSummary): boolean =>
    channel.id === selectedChannelId || (channel.unread && !channel.muted)

  return (
    <div className="flex h-full min-h-0 flex-col text-worktree-sidebar-foreground">
      <EcholSidebarWorkspaceHeader onEditProfile={onEditProfile} onCreateChannel={onAddChannel} />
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
            <EcholSidebarSection
              title={t('echol.shell.channels', 'Channels')}
              folded={channelsFolded}
              onToggle={() => toggle('channels')}
              addLabel={t('echol.sidebar.createChannel', 'Create a channel')}
              onAdd={onAddChannel}
            >
              {(channelsFolded ? channels.filter(keepWhenFolded) : channels).map((channel) => (
                <EcholSidebarChannelRow
                  key={channel.id}
                  channel={channel}
                  selected={channel.id === selectedChannelId}
                  mentioned={echolChannelMentionsOwner(channel, owner.name)}
                />
              ))}
              {channelsFolded ? null : (
                <li>
                  <button
                    type="button"
                    onClick={onAddChannel}
                    className={cn(ECHOL_SIDEBAR_ROW_CLASS, ECHOL_SIDEBAR_IDLE_ROW_CLASS)}
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-worktree-sidebar-foreground/8">
                      <Plus className="size-3" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{addChannelsLabel}</span>
                  </button>
                </li>
              )}
            </EcholSidebarSection>
            {bots.length > 0 ? (
              <EcholSidebarSection
                title={t('echol.sidebar.directMessages', 'Direct messages')}
                folded={folded.has('directMessages')}
                onToggle={() => toggle('directMessages')}
                addLabel={t('echol.sidebar.newMessage', 'New message')}
                onAdd={openEcholQuickSwitcher}
              >
                {folded.has('directMessages')
                  ? null
                  : bots.map((bot) => <EcholSidebarDmRow key={botRefKey(bot)} bot={bot} />)}
              </EcholSidebarSection>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
