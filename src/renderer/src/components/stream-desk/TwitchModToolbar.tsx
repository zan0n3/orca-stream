import React, { useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Toggle } from '@/components/ui/toggle'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatShortDuration } from './stream-desk-format'
import type { TwitchChatModes } from '../../../../shared/twitch-chat-moderation'
import { useTwitchMod, type TwitchModContextValue } from './twitch-mod-context'

const OFF = 'off'
const SLOW_SECONDS = [3, 10, 30, 60, 120]
const FOLLOWER_MINUTES = [0, 10, 60, 1440, 10_080]

function ModeSelect({
  label,
  value,
  options,
  disabled,
  onChange
}: {
  label: string
  value: number | null
  options: { value: number; label: string }[]
  disabled: boolean
  onChange: (value: number | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const current = value === null ? OFF : String(value)
  // Why: Twitch may hold a wait time set elsewhere that this list does not offer; still show it.
  const all = options.some((option) => String(option.value) === current)
    ? options
    : [...options, ...(value === null ? [] : [{ value, label: String(value) }])]
  return (
    <Select
      value={current}
      disabled={disabled}
      onValueChange={(next) => onChange(next === OFF ? null : Number(next))}
    >
      <SelectTrigger size="sm" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={OFF}>
          {label}: {t('auto.components.streamDesk.mod.off', 'off')}
        </SelectItem>
        {all.map((option) => (
          <SelectItem key={option.value} value={String(option.value)}>
            {label}: {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function ClearChatDialog({
  mod,
  open,
  onOpenChange
}: {
  mod: TwitchModContextValue
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t('auto.components.streamDesk.mod.clearTitle', 'Clear chat for everyone?')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'auto.components.streamDesk.mod.clearDescription',
              'Twitch removes every message now in chat for all viewers.'
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('auto.components.streamDesk.mod.cancel', 'Cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={mod.busy}
            onClick={async () => {
              if (await mod.run({ type: 'clear-chat' })) {
                onOpenChange(false)
              }
            }}
          >
            {t('auto.components.streamDesk.mod.clear', 'Clear chat')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Chat mode, shield mode, blocked terms and clear chat controls above the stream desk chat. */
export function TwitchModToolbar(): React.JSX.Element | null {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const mod = useTwitchMod()
  const [confirmClear, setConfirmClear] = useState(false)
  if (!mod) {
    return null
  }
  const modes = mod.state?.modes ?? null
  const shield = mod.state?.shieldActive ?? null
  const terms = mod.state?.blockedTerms ?? null
  const setModes = (settings: Partial<TwitchChatModes>): void => {
    void mod.run({ type: 'chat-settings', settings })
  }
  const modeToggle = (key: 'emoteMode' | 'subscriberMode' | 'uniqueChatMode', label: string) => (
    <Toggle
      variant="outline"
      size="sm"
      disabled={!modes || mod.busy}
      pressed={modes?.[key] ?? false}
      onPressedChange={(pressed) => setModes({ [key]: pressed })}
    >
      {label}
    </Toggle>
  )

  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-border px-3 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <ModeSelect
          label={t('auto.components.streamDesk.mod.slow', 'Slow')}
          value={modes?.slowModeSeconds ?? null}
          options={SLOW_SECONDS.map((seconds) => ({
            value: seconds,
            label: formatShortDuration(seconds, intlLocale)
          }))}
          disabled={!modes || mod.busy}
          onChange={(slowModeSeconds) => setModes({ slowModeSeconds })}
        />
        <ModeSelect
          label={t('auto.components.streamDesk.mod.followers', 'Followers')}
          value={modes?.followerModeMinutes ?? null}
          options={FOLLOWER_MINUTES.map((minutes) => ({
            value: minutes,
            label:
              minutes === 0
                ? t('auto.components.streamDesk.mod.anyFollower', 'any')
                : formatShortDuration(minutes * 60, intlLocale)
          }))}
          disabled={!modes || mod.busy}
          onChange={(followerModeMinutes) => setModes({ followerModeMinutes })}
        />
        {modeToggle('emoteMode', t('auto.components.streamDesk.mod.emoteOnly', 'Emote only'))}
        {modeToggle('subscriberMode', t('auto.components.streamDesk.mod.subsOnly', 'Subs only'))}
        {modeToggle('uniqueChatMode', t('auto.components.streamDesk.mod.unique', 'Unique chat'))}
        <Toggle
          variant="outline"
          size="sm"
          disabled={shield === null || mod.busy}
          pressed={shield ?? false}
          onPressedChange={(enabled) => void mod.run({ type: 'shield', enabled })}
        >
          <ShieldAlert className={shield ? 'text-destructive' : undefined} />
          {shield
            ? t('auto.components.streamDesk.mod.shieldOn', 'Shield mode on')
            : t('auto.components.streamDesk.mod.shield', 'Shield mode')}
        </Toggle>
        <span className="flex-1" />
        <Button variant="outline" size="sm" onClick={() => mod.openBlockedTerms()}>
          {terms
            ? t('auto.components.streamDesk.mod.blockedTermsCount', 'Blocked terms ({{count}})', {
                count: terms.length
              })
            : t('auto.components.streamDesk.mod.blockedTerms', 'Blocked terms')}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setConfirmClear(true)}>
          {t('auto.components.streamDesk.mod.clear', 'Clear chat')}
        </Button>
      </div>
      {mod.state?.needsReauth ? (
        <p className="text-xs text-destructive">
          {t(
            'auto.components.streamDesk.mod.needsReauth',
            'Some mod tools need new Twitch permissions. Sign out of Twitch in Orca settings and sign in again.'
          )}
        </p>
      ) : null}
      <ClearChatDialog mod={mod} open={confirmClear} onOpenChange={setConfirmClear} />
    </div>
  )
}
