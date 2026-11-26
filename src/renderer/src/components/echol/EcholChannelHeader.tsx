// Slack's channel header: `# name ▾` and topic, members, reply mode, star and more; then the tab row.
import {
  ChevronDown,
  FileText,
  Hash,
  MessageSquareText,
  MessagesSquare,
  Pin,
  Star
} from 'lucide-react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import type { EcholDetailsSection } from './EcholDetailsDialog'
import type { EcholChannelTab } from './echol-header-memory'
import type { EcholRosterMember } from './echol-header-roster'
import { EcholHeaderMembersButton } from './EcholHeaderMembersButton'
import { EcholHeaderMenu } from './EcholHeaderMenu'
import { EcholHeaderReplyMode } from './EcholHeaderReplyMode'
import { updateEcholChannelMeta } from './use-echol-channels'

function isChannelTab(value: string): value is EcholChannelTab {
  return value === 'messages' || value === 'canvas' || value === 'pins'
}

export function EcholChannelHeader({
  channelId,
  name,
  topic,
  group,
  channel,
  roster,
  canvasAvailable,
  pinCount,
  tab,
  onTabChange,
  threadsOpen,
  onToggleThreads,
  onOpenDetails,
  onOpenSettings,
  onOpenProfile
}: {
  channelId: string
  name: string
  topic: string | null
  group: BotGroup
  /** Null while the channel list has not caught up with the group. */
  channel: EcholChannelSummary | null
  roster: readonly EcholRosterMember[]
  canvasAvailable: boolean
  pinCount: number
  tab: EcholChannelTab
  onTabChange: (tab: EcholChannelTab) => void
  threadsOpen: boolean
  onToggleThreads: () => void
  onOpenDetails: (section: EcholDetailsSection) => void
  onOpenSettings: () => void
  onOpenProfile: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const starLabel = channel?.starred
    ? t('echol.header.unstar', 'Remove from starred')
    : t('echol.header.star', 'Star channel')
  const threadsLabel = t('echol.channel.threads', 'Threads')
  return (
    <header className="shrink-0 border-b border-border">
      <div className="flex h-12 min-w-0 items-center gap-2 pr-3 pl-2">
        <button
          type="button"
          className="flex h-8 min-w-0 shrink items-center gap-1 rounded-md px-2 text-base font-semibold text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label={t('echol.header.detailsFor', 'Details for #{{name}}', { name })}
          onClick={() => onOpenDetails('about')}
        >
          <Hash className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{name}</span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
        {topic ? (
          <>
            <span aria-hidden className="h-4 w-px shrink-0 bg-border" />
            <button
              type="button"
              className="min-w-0 flex-1 truncate rounded-sm text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              title={topic}
              onClick={() => onOpenDetails('about')}
            >
              {topic}
            </button>
          </>
        ) : (
          <span className="flex-1" />
        )}
        <div className="flex shrink-0 items-center gap-1">
          <EcholHeaderMembersButton roster={roster} onOpen={() => onOpenDetails('members')} />
          <EcholHeaderReplyMode group={group} onOpenSettings={onOpenSettings} />
          {channel ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Toggle
                  size="sm"
                  aria-label={starLabel}
                  pressed={channel.starred}
                  onPressedChange={(starred) => updateEcholChannelMeta(channelId, { starred })}
                >
                  <Star className={channel.starred ? 'size-4 fill-current' : 'size-4'} />
                </Toggle>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={4}>
                {starLabel}
              </TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <Toggle
                size="sm"
                aria-label={threadsLabel}
                pressed={threadsOpen}
                onPressedChange={onToggleThreads}
              >
                <MessagesSquare className="size-4" />
              </Toggle>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {threadsLabel}
            </TooltipContent>
          </Tooltip>
          <EcholHeaderMenu
            muted={channel ? channel.muted : null}
            onOpenDetails={() => onOpenDetails('about')}
            onOpenSettings={onOpenSettings}
            onToggleMuted={() => updateEcholChannelMeta(channelId, { muted: !channel?.muted })}
            onOpenThreads={() => {
              if (!threadsOpen) {
                onToggleThreads()
              }
            }}
            onOpenProfile={onOpenProfile}
          />
        </div>
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (isChannelTab(value)) {
            onTabChange(value)
          }
        }}
      >
        <div className="flex h-8 items-end gap-3 px-4">
          <TabsList variant="line" size="sm">
            <TabsTrigger value="messages">
              <MessageSquareText className="size-3.5" />
              {t('echol.header.tabMessages', 'Messages')}
            </TabsTrigger>
            {canvasAvailable ? (
              <TabsTrigger value="canvas">
                <FileText className="size-3.5" />
                {t('echol.header.tabCanvas', 'Canvas')}
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="pins">
              <Pin className="size-3.5" />
              {t('echol.header.tabPins', 'Pins')}
              {pinCount > 0 ? (
                <span className="text-muted-foreground tabular-nums">{pinCount}</span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>
    </header>
  )
}
