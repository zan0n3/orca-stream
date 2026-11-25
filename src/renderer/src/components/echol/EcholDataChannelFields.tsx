// The fields New channel and Channel settings share: name, topic, bots and who answers.
import { useId, useState } from 'react'
import { Hash } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { botRefKey } from '@/lib/bot-hosts'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { Bot } from '../../../../shared/bot-types'
import { BotAvatar } from '../bots/BotAvatar'
import { BotGroupMemberHostGroup, BotGroupMemberRow } from '../bots/BotGroupMemberRow'
import { BotPickFilter, BotPickRows, FILTER_FROM, filterByName } from '../bots/BotPickList'
import { useBotPurposes } from '../bots/use-bot-purposes'
import type {
  EcholChannelDraft,
  EcholChannelDraftProblem,
  EcholReplyChoice
} from './echol-data-channel-draft'
import { ECHOL_CHANNEL_NAME_MAX_LENGTH } from './echol-data-channel-name'

export const ECHOL_TOPIC_MAX_LENGTH = 250

export function useEcholDraftProblemText(): (problem: EcholChannelDraftProblem) => string {
  const t = useTranslate()
  return (problem) => {
    switch (problem) {
      case 'empty':
        return t('echol.data.nameEmpty', 'Name the channel')
      case 'characters':
        return t(
          'echol.data.nameCharacters',
          'Use lowercase letters, numbers, hyphens and underscores'
        )
      case 'tooLong':
        return t('echol.data.nameTooLong', 'Names can be up to {{count}} characters', {
          count: ECHOL_CHANNEL_NAME_MAX_LENGTH
        })
      case 'taken':
        return t('echol.data.nameTaken', 'A channel with this name already exists')
      case 'pickBot':
        return t('echol.data.pickBot', 'Pick a bot')
      case 'needsLocal':
        return t('echol.data.needsLocal', 'Pick at least one bot on this computer')
      case 'pickReplier':
        return t('echol.data.pickReplier', 'Pick which bot answers')
    }
  }
}

const NAME_PROBLEMS = new Set<EcholChannelDraftProblem>(['empty', 'characters', 'tooLong', 'taken'])

export function EcholDataChannelFields({
  draft,
  disabled,
  submitted,
  autoFocusName,
  onSubmit
}: {
  draft: EcholChannelDraft
  disabled: boolean
  /** A save was tried: an empty name now says so. */
  submitted: boolean
  autoFocusName?: boolean
  onSubmit: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const problemText = useEcholDraftProblemText()
  const purposes = useBotPurposes()
  const [query, setQuery] = useState('')
  const nameProblem =
    draft.problem && NAME_PROBLEMS.has(draft.problem) && (draft.problem !== 'empty' || submitted)
      ? draft.problem
      : null
  const shownBots = filterByName(draft.bots, query, (bot) => bot.name)
  const byHost = draft.manyHosts ? Map.groupBy(shownBots, (bot) => bot.hostId) : null
  const someUnavailable = shownBots.some(draft.unavailable)
  const renderBot = (bot: Bot, hostLabel?: string) => {
    const key = botRefKey(bot)
    const unavailable = draft.unavailable(bot)
    return (
      <BotGroupMemberRow
        key={key}
        bot={bot}
        purpose={purposes.get(key) ?? null}
        on={!unavailable && draft.selected.includes(key)}
        pop={false}
        disabled={disabled || unavailable}
        describedBy={unavailable ? `${ids}-elsewhere` : undefined}
        showHost={false}
        hostLabel={hostLabel}
        compact
        onToggle={() => draft.toggle(bot)}
      />
    )
  }
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor={`${ids}-name`} variant="dialog-field">
          {t('echol.data.name', 'Name')}
        </Label>
        <div className="relative">
          <Hash
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id={`${ids}-name`}
            inset="leadingIcon"
            autoFocus={autoFocusName}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={draft.name}
            maxLength={ECHOL_CHANNEL_NAME_MAX_LENGTH}
            placeholder={t('echol.data.namePlaceholder', 'e.g. release-notes')}
            aria-invalid={nameProblem ? true : undefined}
            aria-describedby={nameProblem ? `${ids}-name-error` : undefined}
            onChange={(event) => draft.setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                onSubmit()
              }
            }}
          />
        </div>
        {nameProblem ? (
          <p id={`${ids}-name-error`} role="alert" className="text-xs text-destructive">
            {problemText(nameProblem)}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${ids}-topic`} variant="dialog-field">
          {t('echol.data.topic', 'Topic')}
          <span className="font-normal text-muted-foreground">
            {t('echol.data.optional', '(optional)')}
          </span>
        </Label>
        <Input
          id={`${ids}-topic`}
          autoComplete="off"
          disabled={disabled}
          value={draft.topic}
          maxLength={ECHOL_TOPIC_MAX_LENGTH}
          placeholder={t('echol.data.topicPlaceholder', 'What is this channel for?')}
          onChange={(event) => draft.setTopic(event.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label id={`${ids}-bots`} variant="dialog-field">
            {t('echol.data.bots', 'Bots')}
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {draft.selected.length > 0
              ? t('echol.data.picked', '{{count}} picked', { count: draft.selected.length })
              : null}
          </span>
        </div>
        {draft.bots.length > FILTER_FROM ? (
          <BotPickFilter value={query} onChange={setQuery} compact />
        ) : null}
        <BotPickRows role="group" labelledBy={`${ids}-bots`} compact>
          {draft.bots.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              {t('echol.data.noBots', 'No bots yet. Make one from the Bots page first.')}
            </p>
          ) : shownBots.length === 0 ? (
            <p role="status" className="px-2 py-1.5 text-xs text-muted-foreground">
              {t('echol.data.noMatches', 'No matches')}
            </p>
          ) : byHost ? (
            [...byHost].map(([hostId, bots]) => (
              <BotGroupMemberHostGroup
                key={hostId}
                hostId={hostId}
                showLabel
                renderMembers={(hostLabel) => bots.map((bot) => renderBot(bot, hostLabel))}
              />
            ))
          ) : (
            shownBots.map((bot) => renderBot(bot))
          )}
        </BotPickRows>
        {someUnavailable ? (
          <p id={`${ids}-elsewhere`} className="text-xs text-muted-foreground">
            {draft.canMix
              ? t('echol.data.pairedOnly', 'Channels can add bots only from paired computers.')
              : t('echol.data.sameComputer', 'Bots in a channel must be on the same computer.')}
          </p>
        ) : null}
      </div>
      <EcholReplyField draft={draft} disabled={disabled} />
    </div>
  )
}

function EcholReplyField({
  draft,
  disabled
}: {
  draft: EcholChannelDraft
  disabled: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const options: { value: EcholReplyChoice; label: string }[] = [
    { value: 'all', label: t('echol.data.replyAll', 'All bots answer') },
    { value: 'mentions', label: t('echol.data.replyMentions', 'Only @mentioned bots') },
    { value: 'bot', label: t('echol.data.replyOne', 'One bot answers') }
  ]
  return (
    <div className="grid gap-1.5">
      <Label id={`${ids}-reply`} variant="dialog-field">
        {t('echol.data.replies', 'Replies')}
      </Label>
      <RadioGroup
        aria-labelledby={`${ids}-reply`}
        value={draft.reply}
        disabled={disabled}
        onValueChange={(value) => {
          const option = options.find((entry) => entry.value === value)
          if (option) {
            draft.setReply(option.value)
          }
        }}
      >
        {options.map((option) => (
          <div key={option.value} className="flex min-h-7 items-center gap-2">
            <RadioGroupItem id={`${ids}-${option.value}`} value={option.value} />
            <Label htmlFor={`${ids}-${option.value}`} variant="dialog">
              {option.label}
            </Label>
            {option.value === 'bot' && draft.reply === 'bot' ? (
              <Select
                value={draft.replier ? botRefKey(draft.replier) : undefined}
                disabled={disabled || draft.repliers.length === 0}
                onValueChange={(key) => {
                  const bot = draft.repliers.find((entry) => botRefKey(entry) === key)
                  if (bot) {
                    draft.setReplier(bot)
                  }
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="ml-auto max-w-48"
                  aria-label={t('echol.data.whichBot', 'Bot that answers')}
                >
                  <SelectValue placeholder={t('echol.data.pickReplierShort', 'Pick a bot')} />
                </SelectTrigger>
                <SelectContent>
                  {draft.repliers.map((bot) => (
                    <SelectItem key={botRefKey(bot)} value={botRefKey(bot)}>
                      <BotAvatar bot={bot} className="size-4 rounded text-2xs" />
                      <span className="truncate">{bot.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
        ))}
      </RadioGroup>
    </div>
  )
}
