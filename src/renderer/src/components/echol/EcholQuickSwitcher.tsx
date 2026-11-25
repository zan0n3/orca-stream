// Slack-style "Jump to…": channels and bots by name; Enter opens the channel or the bot's Home chat.
import React, { useMemo, useState } from 'react'
import { BellOff, Hash, Plus } from 'lucide-react'
import {
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { useTranslate } from '@/i18n/use-translate'
import { openBotHomeTab, useBots } from '@/lib/bot-catalog'
import { BotAvatar } from '@/components/bots/BotAvatar'
import type { Bot } from '../../../../shared/bot-types'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import { openEchol } from './echol-navigation'
import { useEcholChannels } from './use-echol-channels'
import {
  parseEcholSwitcherQuery,
  rankEcholSwitcherCandidates,
  type EcholSwitcherCandidate
} from './echol-switcher-ranking'
import {
  echolSwitcherChannelKey,
  readEcholSwitcherRecents,
  rememberEcholSwitcherPick
} from './echol-switcher-recents'

const CREATE_VALUE = 'echol-switcher-create'
const ROW_CLASS = 'flex min-w-0 flex-1 items-center gap-2.5'

type SwitcherEntry =
  | (EcholSwitcherCandidate & { kind: 'channel'; channel: EcholChannelSummary })
  | (EcholSwitcherCandidate & { kind: 'bot'; bot: Bot })

function channelEntry(channel: EcholChannelSummary): SwitcherEntry {
  return {
    key: echolSwitcherChannelKey(channel.id),
    kind: 'channel',
    name: channel.name,
    unread: channel.unread,
    channel
  }
}

function botEntry(bot: Bot): SwitcherEntry {
  return { key: `bot:${bot.hostId}:${bot.id}`, kind: 'bot', name: bot.name, unread: false, bot }
}

export function EcholQuickSwitcher({
  open,
  onOpenChange,
  onCreateChannel
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the typed name after the switcher closes. */
  onCreateChannel: (name: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { channels } = useEcholChannels()
  const bots = useBots(open)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  // Read on each open, so a pick made since shows up.
  const recents = useMemo(() => (open ? readEcholSwitcherRecents() : []), [open])

  const entries = useMemo(
    () => [...channels.map(channelEntry), ...bots.map(botEntry)],
    [channels, bots]
  )
  const ranked = rankEcholSwitcherCandidates(entries, query, recents)
  const parsed = parseEcholSwitcherQuery(query)
  const offerCreate =
    parsed.text !== '' &&
    parsed.kind !== 'bot' &&
    !channels.some((channel) => channel.name.toLowerCase() === parsed.text.toLowerCase())
  const values = [...ranked.map((entry) => entry.key), ...(offerCreate ? [CREATE_VALUE] : [])]

  const close = (): void => {
    setQuery('')
    setSelected('')
    onOpenChange(false)
  }

  const pick = (entry: SwitcherEntry): void => {
    rememberEcholSwitcherPick(entry.key)
    close()
    if (entry.kind === 'channel') {
      openEchol(entry.channel.id)
    } else {
      void openBotHomeTab(entry.bot)
    }
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      shouldFilter={false}
      commandProps={{
        className: 'jump-palette-command',
        value: values.includes(selected) ? selected : (values[0] ?? ''),
        onValueChange: setSelected,
        loop: true
      }}
      title={t('echol.switcher.title', 'Jump to')}
      description={t('echol.switcher.description', 'Find an Echol channel or a bot.')}
      contentClassName="w-[560px]"
    >
      <div data-echol-quick-switcher="" className="contents">
        <CommandInput
          placeholder={t('echol.switcher.placeholder', 'Jump to a channel or bot…')}
          value={query}
          onValueChange={(value) => {
            setQuery(value)
            setSelected('')
          }}
        />
        <CommandList>
          <CommandEmpty>{t('echol.switcher.empty', 'No channels or bots match.')}</CommandEmpty>
          {ranked.map((entry) => (
            <CommandItem key={entry.key} value={entry.key} onSelect={() => pick(entry)}>
              <span className={ROW_CLASS}>
                {entry.kind === 'channel' ? (
                  <ChannelRow channel={entry.channel} />
                ) : (
                  <BotRow bot={entry.bot} />
                )}
              </span>
            </CommandItem>
          ))}
          {offerCreate ? (
            <CommandItem
              value={CREATE_VALUE}
              onSelect={() => {
                const name = parsed.text
                close()
                onCreateChannel(name)
              }}
            >
              <span className={ROW_CLASS}>
                <Plus className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">
                  {t('echol.switcher.createChannel', 'Create channel ‘{{name}}’', {
                    name: parsed.text
                  })}
                </span>
              </span>
            </CommandItem>
          ) : null}
        </CommandList>
      </div>
    </CommandDialog>
  )
}

function ChannelRow({ channel }: { channel: EcholChannelSummary }): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <Hash className="size-4 shrink-0 text-muted-foreground" />
      <span
        className={
          channel.unread ? 'min-w-0 flex-1 truncate font-semibold' : 'min-w-0 flex-1 truncate'
        }
      >
        {channel.name}
      </span>
      {channel.muted ? (
        <BellOff
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-label={t('echol.switcher.muted', 'Muted')}
        />
      ) : null}
      {channel.unread ? (
        <span className="text-2xs text-muted-foreground">
          {t('echol.switcher.unread', 'Unread')}
        </span>
      ) : null}
    </>
  )
}

function BotRow({ bot }: { bot: Bot }): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <BotAvatar bot={bot} className="size-4 shrink-0 rounded-[4px] text-3xs" />
      <span className="min-w-0 flex-1 truncate">{bot.name}</span>
      <span className="text-2xs text-muted-foreground">{t('echol.switcher.botKind', 'Bot')}</span>
    </>
  )
}
