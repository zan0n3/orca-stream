import React from 'react'
import { ChevronDown, Hash, SquarePen, UserRound, Search } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EcholAppIcon } from './EcholSidebarAppIcon'
import { openEcholQuickSwitcher } from './echol-switcher-open-state'

/** Slack's workspace header: Echol's picture and name opening a menu, and a compose button. */
export function EcholSidebarWorkspaceHeader({
  onEditProfile,
  onCreateChannel
}: {
  onEditProfile: () => void
  onCreateChannel: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const jumpShortcut = useOptionalShortcutLabel('echol.quickSwitcher')
  const composeLabel = t('echol.sidebar.newMessage', 'New message')
  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-worktree-sidebar-divider pr-2 pl-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left outline-none transition-colors hover:bg-worktree-sidebar-foreground/8 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <EcholAppIcon size={28} />
            <h1 className="min-w-0 truncate text-base font-semibold">
              {t('echol.shell.title', 'Echol')}
            </h1>
            <ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-56">
          <DropdownMenuItem onSelect={onEditProfile}>
            <UserRound aria-hidden />
            {t('echol.sidebar.editProfile', 'Edit your profile')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onCreateChannel}>
            <Hash aria-hidden />
            {t('echol.sidebar.createChannel', 'Create a channel')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={openEcholQuickSwitcher}>
            <Search aria-hidden />
            {t('echol.sidebar.jumpTo', 'Jump to…')}
            {jumpShortcut ? <DropdownMenuShortcut>{jumpShortcut}</DropdownMenuShortcut> : null}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={composeLabel}
            onClick={openEcholQuickSwitcher}
          >
            <SquarePen className="size-4" aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {composeLabel}
        </TooltipContent>
      </Tooltip>
    </header>
  )
}
