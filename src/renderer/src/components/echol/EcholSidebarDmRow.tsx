import React from 'react'
import { useWorktreeActivityStatus } from '@/components/sidebar/workspace-card/activity/use-worktree-activity-status'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { openBotHomeTab } from '@/lib/bot-catalog'
import { useBotHostOffline } from '@/lib/bot-host-views'
import type { Bot } from '../../../../shared/bot-types'
import { foldBotStatus, type BotRowStatus } from '../../../../shared/bots/bot-row-status'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { BotAvatar } from '../bots/BotAvatar'
import { ECHOL_SIDEBAR_IDLE_ROW_CLASS, ECHOL_SIDEBAR_ROW_CLASS } from './echol-sidebar-row-classes'

/** The bot's home status, as its Bots sidebar row reads it; null while its server is down. */
function useEcholBotPresence(bot: Bot): BotRowStatus | null {
  const status = foldBotStatus(
    useWorktreeActivityStatus(folderWorkspaceKey(bot.folderWorkspaceId)),
    bot.paused
  )
  return useBotHostOffline(bot.hostId) ? null : status
}

function PresenceDot({ presence }: { presence: BotRowStatus | null }): React.JSX.Element {
  const t = useTranslate()
  const label =
    presence === 'working'
      ? t('echol.sidebar.presenceWorking', 'Working')
      : presence === 'permission'
        ? t('echol.sidebar.presenceNeedsYou', 'Needs you')
        : presence === null
          ? t('echol.sidebar.presenceOffline', 'Disconnected')
          : t('echol.sidebar.presenceIdle', 'Idle')
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-worktree-sidebar',
        presence === 'working'
          ? 'bg-status-success'
          : presence === 'permission'
            ? 'bg-status-warning'
            : 'border-[1.5px] border-worktree-sidebar-foreground/50 bg-worktree-sidebar'
      )}
    />
  )
}

/** A bot as a Slack direct message: picture, presence and name; opens its Home Chat. */
export function EcholSidebarDmRow({ bot }: { bot: Bot }): React.JSX.Element {
  const presence = useEcholBotPresence(bot)
  return (
    <li>
      <button
        type="button"
        onClick={() => void openBotHomeTab(bot)}
        className={cn(
          ECHOL_SIDEBAR_ROW_CLASS,
          ECHOL_SIDEBAR_IDLE_ROW_CLASS,
          (bot.paused || presence === null) && 'opacity-60'
        )}
      >
        <span className="relative shrink-0">
          <BotAvatar bot={bot} className="size-5 rounded-md text-3xs" />
          <PresenceDot presence={presence} />
        </span>
        <span className="min-w-0 flex-1 truncate">{bot.name}</span>
      </button>
    </li>
  )
}
