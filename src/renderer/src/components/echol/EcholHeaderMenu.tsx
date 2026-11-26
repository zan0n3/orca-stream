// The channel header's kebab: details, settings, mute, threads and the owner's own profile.
import {
  BellOff,
  Bell,
  Info,
  MessagesSquare,
  MoreVertical,
  Settings2,
  UserRoundPen
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

export function EcholHeaderMenu({
  muted,
  onOpenDetails,
  onOpenSettings,
  onToggleMuted,
  onOpenThreads,
  onOpenProfile
}: {
  /** Null while the channel list has not caught up with the group. */
  muted: boolean | null
  onOpenDetails: () => void
  onOpenSettings: () => void
  onToggleMuted: () => void
  onOpenThreads: () => void
  onOpenProfile: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const moreLabel = t('echol.header.more', 'More channel actions')
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={moreLabel}>
              <MoreVertical />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {moreLabel}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onOpenDetails}>
          <Info />
          {t('echol.header.openDetails', 'Channel details')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onOpenThreads}>
          <MessagesSquare />
          {t('echol.header.openThreads', 'Threads')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onOpenSettings}>
          <Settings2 />
          {t('echol.header.openSettings', 'Channel settings…')}
        </DropdownMenuItem>
        {muted !== null ? (
          <DropdownMenuItem onSelect={onToggleMuted}>
            {muted ? <Bell /> : <BellOff />}
            {muted
              ? t('echol.header.unmute', 'Unmute channel')
              : t('echol.header.mute', 'Mute channel')}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onOpenProfile}>
          <UserRoundPen />
          {t('echol.header.editProfile', 'Edit your profile…')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
