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
import { translate } from '@/i18n/i18n'
import type { TwitchChatModes } from '../../../../shared/twitch-chat-moderation'
import { useTwitchMod, type TwitchModContextValue } from './twitch-mod-context'

const OFF = 'off'
const SLOW_SECONDS = [3, 10, 30, 60, 120]
const FOLLOWER_MINUTES: { minutes: number; label: string }[] = [
  { minutes: 0, label: 'any' },
  { minutes: 10, label: '10m' },
  { minutes: 60, label: '1h' },
  { minutes: 1440, label: '1d' },
  { minutes: 10_080, label: '1w' }
]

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
          {label}: {translate('auto.components.streamDesk.mod.off', 'off')}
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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {translate('auto.components.streamDesk.mod.clearTitle', 'Clear chat for everyone?')}
          </DialogTitle>
          <DialogDescription>
            {translate(
              'auto.components.streamDesk.mod.clearDescription',
              'Twitch removes every message now in chat for all viewers.'
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {translate('auto.components.streamDesk.mod.cancel', 'Cancel')}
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
            {translate('auto.components.streamDesk.mod.clear', 'Clear chat')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Chat mode, shield mode, blocked terms and clear chat controls above the stream desk chat. */
export function TwitchModToolbar(): React.JSX.Element | null {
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
          label={translate('auto.components.streamDesk.mod.slow', 'Slow')}
          value={modes?.slowModeSeconds ?? null}
          options={SLOW_SECONDS.map((seconds) => ({ value: seconds, label: `${seconds}s` }))}
          disabled={!modes || mod.busy}
          onChange={(slowModeSeconds) => setModes({ slowModeSeconds })}
        />
        <ModeSelect
          label={translate('auto.components.streamDesk.mod.followers', 'Followers')}
          value={modes?.followerModeMinutes ?? null}
          options={FOLLOWER_MINUTES.map(({ minutes, label }) => ({ value: minutes, label }))}
          disabled={!modes || mod.busy}
          onChange={(followerModeMinutes) => setModes({ followerModeMinutes })}
        />
        {modeToggle(
          'emoteMode',
          translate('auto.components.streamDesk.mod.emoteOnly', 'Emote only')
        )}
        {modeToggle(
          'subscriberMode',
          translate('auto.components.streamDesk.mod.subsOnly', 'Subs only')
        )}
        {modeToggle(
          'uniqueChatMode',
          translate('auto.components.streamDesk.mod.unique', 'Unique chat')
        )}
        <Toggle
          variant="outline"
          size="sm"
          disabled={shield === null || mod.busy}
          pressed={shield ?? false}
          onPressedChange={(enabled) => void mod.run({ type: 'shield', enabled })}
        >
          <ShieldAlert className={shield ? 'text-destructive' : undefined} />
          {shield
            ? translate('auto.components.streamDesk.mod.shieldOn', 'Shield mode on')
            : translate('auto.components.streamDesk.mod.shield', 'Shield mode')}
        </Toggle>
        <span className="flex-1" />
        <Button variant="outline" size="sm" onClick={() => mod.openBlockedTerms()}>
          {terms
            ? translate(
                'auto.components.streamDesk.mod.blockedTermsCount',
                'Blocked terms ({{count}})',
                {
                  count: terms.length
                }
              )
            : translate('auto.components.streamDesk.mod.blockedTerms', 'Blocked terms')}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setConfirmClear(true)}>
          {translate('auto.components.streamDesk.mod.clear', 'Clear chat')}
        </Button>
      </div>
      {mod.state?.needsReauth ? (
        <p className="text-xs text-destructive">
          {translate(
            'auto.components.streamDesk.mod.needsReauth',
            'Some mod tools need new Twitch permissions. Sign out of Twitch in Orca settings and sign in again.'
          )}
        </p>
      ) : null}
      <ClearChatDialog mod={mod} open={confirmClear} onOpenChange={setConfirmClear} />
    </div>
  )
}
