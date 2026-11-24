import React from 'react'
import { Badge } from '@/components/ui/badge'
import { translate } from '@/i18n/i18n'
import { StreamPrivacyButton } from '../right-sidebar/StreamPrivacyButton'
import type { TwitchStreamStats } from '../../../../shared/twitch-chat-types'
import { formatElapsed } from './stream-desk-format'

export function StreamDeskHeader({
  stats,
  channel,
  now
}: {
  stats: TwitchStreamStats | null
  channel: string
  now: number
}): React.JSX.Element {
  const live = stats?.live === true
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-2.5">
      <Badge variant={live ? 'destructive' : 'secondary'}>
        {live
          ? translate('auto.components.streamDesk.live', 'LIVE')
          : translate('auto.components.streamDesk.offline', 'OFFLINE')}
      </Badge>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-base font-semibold">
            {channel || translate('auto.components.streamDesk.noChannel', 'No channel set')}
          </span>
          {live && stats.startedAt ? (
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {formatElapsed(stats.startedAt, now)}
            </span>
          ) : null}
          {stats?.category ? (
            <span className="truncate text-xs text-muted-foreground">{stats.category}</span>
          ) : null}
        </div>
        {stats?.title ? (
          <p className="truncate text-xs text-muted-foreground">{stats.title}</p>
        ) : null}
      </div>
      <StreamPrivacyButton />
    </header>
  )
}
