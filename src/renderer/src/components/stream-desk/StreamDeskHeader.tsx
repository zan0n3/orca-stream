import React, { memo } from 'react'
import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import { StreamPrivacyButton } from '../right-sidebar/StreamPrivacyButton'
import type { TwitchStreamStats } from '../../../../shared/twitch-chat-types'
import { formatElapsed } from './stream-desk-format'
import { useNow } from './use-stream-desk-data'

function ElapsedSpan({ since }: { since: number }): React.JSX.Element {
  const now = useNow()
  return (
    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
      {formatElapsed(since, now)}
    </span>
  )
}

export const StreamDeskHeader = memo(function StreamDeskHeader({
  stats,
  channel
}: {
  stats: TwitchStreamStats | null
  channel: string
}): React.JSX.Element {
  const t = useTranslate()
  const live = stats?.live === true
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-2.5">
      <Badge variant={live ? 'destructive' : 'secondary'}>
        {live
          ? t('auto.components.streamDesk.live', 'LIVE')
          : t('auto.components.streamDesk.offline', 'OFFLINE')}
      </Badge>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-base font-semibold">
            {channel || t('auto.components.streamDesk.noChannel', 'No channel set')}
          </span>
          {live && stats.startedAt ? <ElapsedSpan since={stats.startedAt} /> : null}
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
})
