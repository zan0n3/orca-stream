import type { ReactNode } from 'react'
import { User } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { getNativeChatMessageDay } from '../../../../shared/native-chat/transcript/messages/native-chat-message-time'

/** The owner's face on their own lines. */
export function EcholChannelOwnerAvatar(): React.JSX.Element {
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground"
    >
      <User className="size-4" />
    </span>
  )
}

function EcholChannelTime({ at, className }: { at: number; className?: string }) {
  const locale = useIntlLocale()
  const date = new Date(at)
  const full = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short' })
  return (
    <time
      dateTime={date.toISOString()}
      aria-label={full.format(date)}
      className={cn('text-xs whitespace-nowrap text-chat-foreground-faint tabular-nums', className)}
    >
      {new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date)}
    </time>
  )
}

/** One chat line: face, name and time on the first line of a run by one author; later lines in
 *  the run show only their time, on hover. */
export function EcholChannelLine({
  avatar,
  name,
  at,
  continued,
  actions,
  messageId,
  children
}: {
  avatar: ReactNode
  name: string
  at: number
  continued: boolean
  actions?: ReactNode
  /** Lets the chat menu copy this line. */
  messageId?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <div
      data-echol-line
      data-native-chat-message-id={messageId}
      className={cn(
        'group relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2.5 rounded-md px-2 hover:bg-accent/20',
        continued ? 'py-0.5' : 'mt-3 pt-1.5 pb-0.5'
      )}
    >
      <div className="flex justify-center">
        {continued ? (
          <EcholChannelTime
            at={at}
            className="pt-0.5 opacity-0 transition-opacity group-hover:opacity-100"
          />
        ) : (
          avatar
        )}
      </div>
      <div className="min-w-0">
        {continued ? null : (
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-sm font-semibold text-chat-foreground-strong">
              {name}
            </span>
            <EcholChannelTime at={at} />
          </div>
        )}
        <div className="min-w-0 text-sm text-chat-foreground">{children}</div>
      </div>
      {actions ? (
        <div className="absolute top-1 right-2 flex items-center gap-0.5 rounded-md border border-border bg-popover opacity-0 shadow-xs transition-opacity group-hover:opacity-100 [&:has(:focus-visible)]:opacity-100">
          {actions}
        </div>
      ) : null}
    </div>
  )
}

/** A rule between days, named Today, Yesterday, or by its date. */
export function EcholChannelDayRule({ at }: { at: number }): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const today = useNowSnapshot(30_000, getNativeChatMessageDay)
  const date = new Date(at)
  const yesterday = new Date(today.date)
  yesterday.setDate(yesterday.getDate() - 1)
  const label =
    date.toDateString() === today.date.toDateString()
      ? t('echol.channel.today', 'Today')
      : date.toDateString() === yesterday.toDateString()
        ? t('echol.channel.yesterday', 'Yesterday')
        : new Intl.DateTimeFormat(locale, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            ...(date.getFullYear() === today.date.getFullYear() ? {} : { year: 'numeric' })
          }).format(date)
  return (
    <div role="separator" aria-label={label} className="flex items-center gap-3 pt-5 pb-1">
      <span className="h-px flex-1 bg-border" />
      <span className="text-xs font-medium text-chat-foreground-faint">{label}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}
