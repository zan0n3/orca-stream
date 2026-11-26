import React from 'react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useEcholUnreadCount } from './echol-unread'
import { EcholAppIcon } from './EcholSidebarAppIcon'

/** Echol's rail picture, with the unread-channel count over its corner. */
export function EcholShellRailIcon({
  size
}: {
  size: number
  /** The rail's lucide stroke; a picture has none. */
  strokeWidth?: number
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const unread = useEcholUnreadCount()
  return (
    <span className="relative flex items-center justify-center">
      <EcholAppIcon size={size} />
      {unread > 0 ? (
        <span
          role="status"
          aria-label={t('echol.shell.unreadBadge', '{{count}} unread channels', {
            count: unread,
            defaultValue_one: '{{count}} unread channel'
          })}
          className="absolute -top-1.5 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-1 text-3xs font-semibold leading-none text-primary-foreground"
        >
          {unread > 99 ? '99+' : new Intl.NumberFormat(locale).format(unread)}
        </span>
      ) : null}
    </span>
  )
}
