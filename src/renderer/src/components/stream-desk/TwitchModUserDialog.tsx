import React, { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { translate } from '@/i18n/i18n'
import type { TwitchChatMessage } from '../../../../shared/twitch-chat-types'
import { useTwitchChatSnapshot } from '../right-sidebar/use-twitch-chat-snapshot'
import type { TwitchModContextValue } from './twitch-mod-context'

const TIMEOUTS: { seconds: number; label: string }[] = [
  { seconds: 60, label: '1m' },
  { seconds: 600, label: '10m' },
  { seconds: 3600, label: '1h' },
  { seconds: 86_400, label: '24h' },
  { seconds: 604_800, label: '7d' }
]

function SectionLabel({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
      {children}
    </div>
  )
}

/** User card: timeouts, ban, warn, roles and blocked terms for one chatter. Key it by login to reset the reason. */
export function TwitchModUserDialog({
  mod,
  target,
  onOpenChange
}: {
  mod: TwitchModContextValue
  target: { login: string; message?: TwitchChatMessage } | null
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const snapshot = useTwitchChatSnapshot()
  const [reason, setReason] = useState('')
  const login = target?.login ?? ''

  const recent = useMemo(
    () =>
      (snapshot?.messages ?? [])
        .filter((message) => message.login === login)
        .slice(-3)
        .map((message) => message.text),
    [login, snapshot]
  )
  const trimmedReason = reason.trim() || undefined
  const act = async (run: () => Promise<boolean>): Promise<void> => {
    if (await run()) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{login}</DialogTitle>
          <DialogDescription className="break-words">
            {recent.length > 0
              ? recent.join(' · ')
              : translate(
                  'auto.components.streamDesk.mod.noRecent',
                  'No messages from them in this window.'
                )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <div className="space-y-1">
            <Label htmlFor="twitch-mod-reason">
              {translate('auto.components.streamDesk.mod.reason', 'Reason')}
            </Label>
            <p className="text-xs text-muted-foreground">
              {translate(
                'auto.components.streamDesk.mod.reasonHint',
                'Optional for timeouts and bans; required to warn.'
              )}
            </p>
          </div>
          <Input
            id="twitch-mod-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <SectionLabel>
            {translate('auto.components.streamDesk.mod.timeout', 'Time out')}
          </SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {TIMEOUTS.map(({ seconds, label }) => (
              <Button
                key={seconds}
                variant="outline"
                size="xs"
                disabled={mod.busy}
                onClick={() =>
                  void act(() =>
                    mod.run({ type: 'timeout', login, seconds, reason: trimmedReason })
                  )
                }
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <SectionLabel>
            {translate('auto.components.streamDesk.mod.actions', 'Actions')}
          </SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {target?.message ? (
              <Button
                variant="outline"
                size="xs"
                disabled={mod.busy}
                onClick={() => {
                  const messageId = target.message?.id
                  if (messageId) {
                    void act(() => mod.run({ type: 'delete-message', messageId }))
                  }
                }}
              >
                {translate('auto.components.streamDesk.mod.deleteMessage', 'Delete message')}
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="xs"
              disabled={mod.busy || !trimmedReason}
              onClick={() =>
                trimmedReason &&
                void act(() => mod.run({ type: 'warn', login, reason: trimmedReason }))
              }
            >
              {translate('auto.components.streamDesk.mod.warn', 'Warn')}
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={mod.busy}
              onClick={() => void mod.run({ type: 'unban', login })}
            >
              {translate('auto.components.streamDesk.mod.unban', 'Unban')}
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => mod.openBlockedTerms(target?.message?.text ?? '')}
            >
              {translate('auto.components.streamDesk.mod.blockTerm', 'Block a term…')}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="xs" disabled={mod.busy}>
                  {translate('auto.components.streamDesk.mod.roles', 'Roles')}
                  <ChevronDown className="size-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem
                  onSelect={() => void mod.run({ type: 'mod', login, enabled: true })}
                >
                  {translate('auto.components.streamDesk.mod.makeMod', 'Make moderator')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void mod.run({ type: 'vip', login, enabled: true })}
                >
                  {translate('auto.components.streamDesk.mod.makeVip', 'Make VIP')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => void mod.run({ type: 'mod', login, enabled: false })}
                >
                  {translate('auto.components.streamDesk.mod.removeMod', 'Remove moderator')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void mod.run({ type: 'vip', login, enabled: false })}
                >
                  {translate('auto.components.streamDesk.mod.removeVip', 'Remove VIP')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="destructive"
            disabled={mod.busy}
            onClick={() => void act(() => mod.run({ type: 'ban', login, reason: trimmedReason }))}
          >
            {translate('auto.components.streamDesk.mod.ban', 'Ban {{login}}', { login })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
