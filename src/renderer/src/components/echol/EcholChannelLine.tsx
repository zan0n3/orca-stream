import type { ReactNode } from 'react'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { getNativeChatMessageDay } from '../../../../shared/native-chat/transcript/messages/native-chat-message-time'

const fullTimeFormatters = new Map<string, Intl.DateTimeFormat>()
const shortTimeFormatters = new Map<string, Intl.DateTimeFormat>()
const dayLabelFormatters = new Map<string, Intl.DateTimeFormat>()

function getCachedFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  key: string,
  locale: string,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  let formatter = cache.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options)
    cache.set(key, formatter)
  }
  return formatter
}

function EcholChannelTime({
  at,
  gutter = false,
  className
}: {
  at: number
  /** The short form a continued line shows in its gutter: the clock time without AM/PM. */
  gutter?: boolean
  className?: string
}) {
  const locale = useIntlLocale()
  const date = new Date(at)
  const full = getCachedFormatter(fullTimeFormatters, locale, locale, {
    dateStyle: 'full',
    timeStyle: 'short'
  })
  const short = getCachedFormatter(shortTimeFormatters, locale, locale, {
    hour: 'numeric',
    minute: '2-digit'
  })
  const parts = short.formatToParts(date).filter((part) => !gutter || part.type !== 'dayPeriod')
  return (
    <time
      dateTime={date.toISOString()}
      aria-label={full.format(date)}
      className={cn(
        'whitespace-nowrap text-chat-foreground-faint tabular-nums',
        gutter ? 'text-2xs leading-5' : 'text-xs',
        className
      )}
    >
      {parts
        .map((part) => part.value)
        .join('')
        .trim()}
    </time>
  )
}

/** One Slack-style message row: a 36px face, the author's name and time on the first message of a
 *  run; later messages in the run show only their time, in the gutter, on hover. */
export function EcholChannelLine({
  avatar,
  name,
  badge,
  at,
  continued,
  actions,
  messageId,
  children
}: {
  avatar: ReactNode
  name: string
  /** Set after the name, like Slack's APP pill on a bot. */
  badge?: ReactNode
  at: number
  continued: boolean
  /** The hover toolbar. */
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
        'group/line relative grid grid-cols-[calc(var(--spacing)*9)_minmax(0,1fr)] gap-x-2 px-5 hover:bg-accent/20',
        // A row whose menu is open keeps its highlight and toolbar while the pointer is in the menu.
        'has-[[data-echol-toolbar]_[data-state=open]]:bg-accent/20',
        continued ? 'py-0.5' : 'mt-1 pt-2 pb-1'
      )}
    >
      <div className="flex justify-end">
        {continued ? (
          <EcholChannelTime
            at={at}
            gutter
            className="pr-0.5 opacity-0 transition-opacity group-hover/line:opacity-100"
          />
        ) : (
          avatar
        )}
      </div>
      <div className="min-w-0">
        {continued ? null : (
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className="truncate text-sm font-bold text-chat-foreground-strong">{name}</span>
            {badge}
            <EcholChannelTime at={at} className="ml-0.5" />
          </div>
        )}
        <div className="min-w-0 text-sm break-words text-chat-foreground">{children}</div>
      </div>
      {actions ? (
        <div
          data-echol-toolbar
          className={cn(
            'absolute -top-4 right-5 z-20 flex items-center gap-0.5 rounded-md border border-border bg-popover p-0.5 shadow-xs',
            'pointer-events-none opacity-0 transition-opacity',
            'group-hover/line:pointer-events-auto group-hover/line:opacity-100',
            'focus-within:pointer-events-auto focus-within:opacity-100',
            'has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100'
          )}
        >
          {actions}
        </div>
      ) : null}
    </div>
  )
}

function useEcholDayLabel(at: number): string {
  const t = useTranslate()
  const locale = useIntlLocale()
  const today = useNowSnapshot(30_000, getNativeChatMessageDay)
  const date = new Date(at)
  const yesterday = new Date(today.date)
  yesterday.setDate(yesterday.getDate() - 1)
  if (date.toDateString() === today.date.toDateString()) {
    return t('echol.channel.today', 'Today')
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return t('echol.channel.yesterday', 'Yesterday')
  }
  const sameYear = date.getFullYear() === today.date.getFullYear()
  return getCachedFormatter(dayLabelFormatters, `${locale}:${sameYear ? 'same' : 'year'}`, locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' })
  }).format(date)
}

/** One day's messages under Slack's centered day pill, which sticks to the top while they scroll. */
export function EcholChannelDaySection({
  at,
  children
}: {
  at: number
  children: ReactNode
}): React.JSX.Element {
  const label = useEcholDayLabel(at)
  return (
    <section aria-label={label} className="relative">
      <span aria-hidden className="absolute inset-x-0 top-[1.125rem] h-px bg-border" />
      <div className="pointer-events-none sticky top-1 z-10 flex justify-center pt-2 pb-1">
        <span
          role="separator"
          aria-label={label}
          className="rounded-full border border-border bg-chat-canvas px-3 py-0.5 text-xs font-semibold text-chat-foreground-strong shadow-xs"
        >
          {label}
        </span>
      </div>
      {children}
    </section>
  )
}

/** Slack's red rule over the first message the owner had not seen when they opened the channel. */
export function EcholChannelNewLine(): React.JSX.Element {
  const t = useTranslate()
  const label = t('echol.message.new', 'New')
  return (
    <div
      role="separator"
      aria-label={t('echol.message.newMessages', 'New messages')}
      className="flex items-center gap-1.5 px-5 py-1"
    >
      <span className="h-px flex-1 bg-destructive" />
      <span className="text-2xs font-semibold text-destructive">{label}</span>
    </div>
  )
}
