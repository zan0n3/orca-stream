import React from 'react'
import { Clock, MoreHorizontal, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { TwitchChatMessage } from '../../../../shared/twitch-chat-types'
import { useTwitchMod } from './twitch-mod-context'

function ActionButton({
  label,
  disabled,
  onClick,
  children
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/** Hover actions on a chat row: delete, 10 minute timeout, and the full user card. */
export function TwitchModMessageActions({
  message
}: {
  message: TwitchChatMessage
}): React.JSX.Element | null {
  const t = useTranslate()
  const mod = useTwitchMod()
  if (!mod || message.login === mod.selfLogin) {
    return null
  }
  return (
    <span className="absolute top-0 right-0 hidden rounded-md bg-background group-focus-within:flex group-hover:flex">
      <ActionButton
        label={t('auto.components.streamDesk.mod.deleteMessage', 'Delete message')}
        disabled={mod.busy}
        onClick={() => void mod.run({ type: 'delete-message', messageId: message.id })}
      >
        <Trash2 />
      </ActionButton>
      <ActionButton
        label={t('auto.components.streamDesk.mod.timeout10', 'Time out for 10 minutes')}
        disabled={mod.busy}
        onClick={() => void mod.run({ type: 'timeout', login: message.login, seconds: 600 })}
      >
        <Clock />
      </ActionButton>
      <ActionButton
        label={t('auto.components.streamDesk.mod.more', 'More mod actions')}
        onClick={() => mod.openUser(message.login, message)}
      >
        <MoreHorizontal />
      </ActionButton>
    </span>
  )
}

/** A chatter's name that opens their user card while mod tools are available. */
export function TwitchModChatterName({ login }: { login: string }): React.JSX.Element {
  const mod = useTwitchMod()
  if (!mod || login === mod.selfLogin) {
    return <span className="truncate">{login}</span>
  }
  return (
    <button
      type="button"
      className="w-full truncate rounded-sm text-left hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      onClick={() => mod.openUser(login)}
    >
      {login}
    </button>
  )
}

/** A message's author name; clicking it opens their mod card (ban, timeout, warn, roles). */
export function TwitchModMessageAuthor({
  message
}: {
  message: TwitchChatMessage
}): React.JSX.Element {
  const mod = useTwitchMod()
  if (!mod || message.login === mod.selfLogin) {
    return <span className="font-semibold">{message.displayName}</span>
  }
  return (
    <button
      type="button"
      className="cursor-pointer rounded-sm font-semibold hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      onClick={() => mod.openUser(message.login, message)}
    >
      {message.displayName}
    </button>
  )
}
