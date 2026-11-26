// Slack's channel details: About, Members, Settings and Pins, opened from the channel's name.
import React, { useId } from 'react'
import { Hash, Pencil, Settings2, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import type { EcholRosterMember } from './echol-header-roster'
import { EcholHeaderMemberAvatar } from './EcholHeaderMemberAvatar'
import { useEcholReplyMode } from './EcholHeaderReplyMode'
import { EcholPinnedPanel } from './EcholPinnedPanel'
import { useEcholPins } from './echol-pins-store'
import { updateEcholChannelMeta } from './use-echol-channels'

export type EcholDetailsSection = 'about' | 'members' | 'settings' | 'pins'

const CREATED: Intl.DateTimeFormatOptions = { dateStyle: 'long' }
const SECTIONS: readonly EcholDetailsSection[] = ['about', 'members', 'settings', 'pins']

function isSection(value: string): value is EcholDetailsSection {
  return SECTIONS.some((section) => section === value)
}

export function EcholDetailsDialog({
  section,
  onSectionChange,
  name,
  group,
  channel,
  roster,
  onClose,
  onOpenSettings,
  onOpenThread
}: {
  /** Null while closed. */
  section: EcholDetailsSection | null
  onSectionChange: (section: EcholDetailsSection) => void
  name: string
  group: BotGroup
  channel: EcholChannelSummary | null
  roster: readonly EcholRosterMember[]
  onClose: () => void
  /** Closes details first: the settings dialog takes over rather than stacking on it. */
  onOpenSettings: () => void
  onOpenThread: (threadId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const pinCount = useEcholPins(section ? group.id : null).length
  return (
    <Dialog open={section !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        size="list"
        className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)]"
      >
        <DialogHeader>
          <DialogTitle>
            <span className="flex min-w-0 items-center gap-1">
              <Hash className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{name}</span>
            </span>
          </DialogTitle>
        </DialogHeader>
        <Tabs
          value={section ?? 'about'}
          onValueChange={(value) => {
            if (isSection(value)) {
              onSectionChange(value)
            }
          }}
          className="min-h-0"
        >
          <div className="border-b border-border">
            <TabsList variant="line" size="sm">
              <TabsTrigger value="about">{t('echol.header.detailsAbout', 'About')}</TabsTrigger>
              <TabsTrigger value="members">
                {t('echol.header.detailsMembers', 'Members')}
                <span className="text-muted-foreground tabular-nums">{roster.length}</span>
              </TabsTrigger>
              <TabsTrigger value="settings">
                {t('echol.header.detailsSettings', 'Settings')}
              </TabsTrigger>
              <TabsTrigger value="pins">
                {t('echol.header.tabPins', 'Pins')}
                {pinCount > 0 ? (
                  <span className="text-muted-foreground tabular-nums">{pinCount}</span>
                ) : null}
              </TabsTrigger>
            </TabsList>
          </div>
          <div className="scrollbar-sleek -mx-5 min-h-72 overflow-y-auto px-5">
            <TabsContent value="about">
              <EcholDetailsAbout
                group={group}
                topic={channel?.topic ?? null}
                onEdit={onOpenSettings}
              />
            </TabsContent>
            <TabsContent value="members">
              <EcholDetailsMembers roster={roster} onAdd={onOpenSettings} />
            </TabsContent>
            <TabsContent value="settings">
              <EcholDetailsSettings
                group={group}
                channel={channel}
                onOpenSettings={onOpenSettings}
              />
            </TabsContent>
            <TabsContent value="pins" className="-mx-5 flex flex-col">
              <EcholPinnedPanel channelId={group.id} onOpenThread={onOpenThread} />
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

function DetailsBlock({
  label,
  action,
  children
}: {
  label: string
  action?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="rounded-md border border-border px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{label}</h3>
        {action}
      </div>
      <div className="mt-1 text-sm text-muted-foreground">{children}</div>
    </section>
  )
}

function EcholDetailsAbout({
  group,
  topic,
  onEdit
}: {
  group: BotGroup
  topic: string | null
  onEdit: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const threads = group.threads?.length ?? 0
  return (
    <div className="grid gap-3">
      <DetailsBlock
        label={t('echol.header.topic', 'Topic')}
        action={
          <Button variant="ghost" size="xs" onClick={onEdit}>
            <Pencil />
            {t('echol.header.edit', 'Edit')}
          </Button>
        }
      >
        {topic ? (
          <p className="break-words text-foreground">{topic}</p>
        ) : (
          t('echol.header.noTopic', 'No topic yet. Add one so the channel says what it is for.')
        )}
      </DetailsBlock>
      <DetailsBlock label={t('echol.header.created', 'Created')}>
        {uiDateTimeFormat(CREATED, locale).format(group.createdAt)}
      </DetailsBlock>
      <DetailsBlock label={t('echol.channel.threads', 'Threads')}>
        {t('echol.header.threadCount', '{{count}} threads', {
          count: threads,
          defaultValue_one: '{{count}} thread'
        })}
      </DetailsBlock>
    </div>
  )
}

function EcholDetailsMembers({
  roster,
  onAdd
}: {
  roster: readonly EcholRosterMember[]
  onAdd: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="grid gap-1">
      <button
        type="button"
        onClick={onAdd}
        className="flex items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm font-medium text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="flex size-9 items-center justify-center rounded-md border border-border bg-muted">
          <UserPlus className="size-4 text-muted-foreground" />
        </span>
        {t('echol.header.addBots', 'Add bots')}
      </button>
      {roster.length === 0 ? (
        <p className="px-2 py-3 text-sm text-muted-foreground">
          {t('echol.header.noMembers', 'No bots in this channel yet.')}
        </p>
      ) : (
        <ul className="grid gap-1">
          {roster.map((member) => (
            <li key={member.key} className="flex min-w-0 items-center gap-3 rounded-md px-2 py-1.5">
              <EcholHeaderMemberAvatar member={member} className="size-9" />
              <span className="min-w-0 truncate text-sm text-foreground">{member.name}</span>
              {member.kind === 'remote' ? (
                <span className="shrink-0 truncate text-xs text-muted-foreground">
                  {t('echol.header.onComputer', 'on {{computer}}', {
                    computer: member.member.computer
                  })}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function EcholDetailsSettings({
  group,
  channel,
  onOpenSettings
}: {
  group: BotGroup
  channel: EcholChannelSummary | null
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const { Icon, label } = useEcholReplyMode(group)
  return (
    <div className="grid gap-3">
      <DetailsBlock
        label={t('echol.header.replies', 'Who answers')}
        action={
          <Button variant="ghost" size="xs" onClick={onOpenSettings}>
            <Pencil />
            {t('echol.header.edit', 'Edit')}
          </Button>
        }
      >
        <span className="flex items-center gap-1.5">
          <Icon className="size-3.5" />
          {label}
        </span>
      </DetailsBlock>
      {channel ? (
        <section className="grid gap-3 rounded-md border border-border px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor={`${ids}-star`} variant="dialog">
              {t('echol.data.star', 'Star this channel')}
            </Label>
            <Switch
              id={`${ids}-star`}
              checked={channel.starred}
              onCheckedChange={(starred) => updateEcholChannelMeta(channel.id, { starred })}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor={`${ids}-mute`} variant="dialog">
              {t('echol.data.mute', 'Mute this channel')}
            </Label>
            <Switch
              id={`${ids}-mute`}
              checked={channel.muted}
              onCheckedChange={(muted) => updateEcholChannelMeta(channel.id, { muted })}
            />
          </div>
        </section>
      ) : null}
      <div>
        <Button variant="outline" size="sm" onClick={onOpenSettings}>
          <Settings2 />
          {t('echol.header.openSettings', 'Channel settings…')}
        </Button>
      </div>
    </div>
  )
}
