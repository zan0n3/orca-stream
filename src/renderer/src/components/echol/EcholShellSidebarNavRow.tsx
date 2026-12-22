import React from 'react'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { useEcholUnreadCount } from './echol-unread'
import { openEchol } from './echol-navigation'
import { EcholAppIcon } from './EcholSidebarAppIcon'

/** Echol's row in the workspace list's nav, for when the app rail (which carries it otherwise) is off. */
export function EcholShellSidebarNavRow(): React.JSX.Element | null {
  const t = useTranslate()
  const locale = useIntlLocale()
  const botsEnabled = useBotsEnabled()
  const appRailVisible = useAppStoreFields(
    ['settings', 'appRailPreview', 'appRailIntroStage'],
    selectAppRailVisible
  )
  const active = useAppStoreKey('activeView', (view) => view === 'echol')
  const unread = useEcholUnreadCount()
  if (!botsEnabled || appRailVisible) {
    return null
  }
  return (
    <button
      type="button"
      onClick={() => openEchol()}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight transition-colors',
        active
          ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
          : 'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
      )}
    >
      <EcholAppIcon size={16} className={cn(!active && 'opacity-80')} />
      <span className="flex-1">{t('echol.shell.title', 'Echol')}</span>
      {unread > 0 ? (
        <span
          aria-label={t('echol.shell.unreadBadge', '{{count}} unread channels', {
            count: unread,
            defaultValue_one: '{{count}} unread channel'
          })}
          className="shrink-0 rounded-full bg-primary px-1.5 py-px text-3xs font-semibold text-primary-foreground"
        >
          {new Intl.NumberFormat(locale).format(unread)}
        </span>
      ) : null}
    </button>
  )
}
