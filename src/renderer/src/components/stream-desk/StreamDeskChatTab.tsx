import React, { memo, useMemo } from 'react'
import { cn } from '@/lib/class-names'
import { translate } from '@/i18n/i18n'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import TwitchChatPanel from '../right-sidebar/TwitchChatPanel'
import type { StreamDeskDashboard, StreamOverlayAgent } from '../../../../shared/stream-overlay'
import type { TwitchChatMessage } from '../../../../shared/twitch-chat-types'
import type { YouTubeChatMessage } from '../../../../shared/youtube-live-chat'
import { formatCount, formatElapsed } from './stream-desk-format'
import { useNow } from './use-stream-desk-data'
import { TwitchModProvider } from './TwitchModProvider'
import { TwitchModToolbar } from './TwitchModToolbar'
import {
  TwitchModChatterName,
  TwitchModMessageActions,
  TwitchModMessageAuthor
} from './TwitchModMessageActions'

function ElapsedValue({ since }: { since: number }): React.JSX.Element {
  const now = useNow()
  return <>{formatElapsed(since, now)}</>
}

function StatTile({ value, label }: { value: React.ReactNode; label: string }): React.JSX.Element {
  return (
    <div className="bg-card px-3 py-2.5">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="px-3 pt-3 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
      {children}
    </div>
  )
}

function agentStateLabel(state: StreamOverlayAgent['state']): string {
  switch (state) {
    case 'working':
      return translate('auto.components.streamDesk.agentWorking', 'Working')
    case 'blocked':
    case 'waiting':
      return translate('auto.components.streamDesk.agentNeedsInput', 'Needs input')
    case 'done':
      return translate('auto.components.streamDesk.agentDone', 'Done')
  }
}

const AgentRow = memo(function AgentRow({
  agent
}: {
  agent: StreamOverlayAgent
}): React.JSX.Element {
  useUiLanguageRevision()
  const name = agent.agent.charAt(0).toUpperCase() + agent.agent.slice(1)
  return (
    <div className="flex min-w-0 items-center gap-2 text-[13px]">
      <span
        className={cn(
          'size-2 shrink-0 rounded-full bg-muted-foreground',
          agent.state === 'working' && 'animate-pulse bg-status-success',
          (agent.state === 'blocked' || agent.state === 'waiting') && 'bg-status-warning'
        )}
      />
      <span className="truncate">
        {name} · {agentStateLabel(agent.state)}
        <span className="text-muted-foreground">
          {agent.tool ? ` · ${agent.tool}` : ''} · <ElapsedValue since={agent.since} />
        </span>
      </span>
    </div>
  )
})

const StreamDeskSidebar = memo(function StreamDeskSidebar({
  dashboard
}: {
  dashboard: StreamDeskDashboard | null
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const stats = dashboard?.stats ?? null
  const live = stats?.live === true
  const agents = dashboard?.agents ?? []
  const rawChatters = stats?.chatters
  const chatters = useMemo(
    () => (rawChatters ? [...rawChatters].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) : null),
    [rawChatters]
  )
  return (
    // Why order-first below md: on the vertical chat screen the stats sit above chat, as on the old page.
    <aside className="order-first flex max-h-[40vh] min-h-0 flex-col border-b border-border bg-card md:order-none md:max-h-none md:border-b-0 md:border-l">
      <div className="grid shrink-0 grid-cols-2 gap-px border-b border-border bg-border">
        <StatTile
          value={live ? formatCount(stats.viewerCount, intlLocale) : '–'}
          label={t('auto.components.streamDesk.viewers', 'Viewers')}
        />
        <StatTile
          value={formatCount(stats?.followerCount, intlLocale)}
          label={t('auto.components.streamDesk.followers', 'Followers')}
        />
        <StatTile
          value={formatCount(stats?.chatterCount, intlLocale)}
          label={t('auto.components.streamDesk.inChat', 'In chat')}
        />
        <StatTile
          value={live && stats.startedAt ? <ElapsedValue since={stats.startedAt} /> : '–'}
          label={t('auto.components.streamDesk.liveFor', 'Live for')}
        />
      </div>
      <SectionLabel>{t('auto.components.streamDesk.agents', 'Agents')}</SectionLabel>
      <div className="flex shrink-0 flex-col gap-1.5 px-3 pb-2">
        {agents.length === 0 ? (
          <span className="text-xs text-muted-foreground">
            {t('auto.components.streamDesk.noAgents', 'No agents running.')}
          </span>
        ) : (
          agents.slice(0, 8).map((agent) => <AgentRow key={agent.id} agent={agent} />)
        )}
      </div>
      <SectionLabel>{t('auto.components.streamDesk.chatters', 'In chat')}</SectionLabel>
      <ul className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-3 pb-3 text-[13px]">
        {stats === null ? (
          <li className="text-xs text-muted-foreground">
            {t(
              'auto.components.streamDesk.signInForStats',
              'Sign in to Twitch in Orca settings to see viewers and who is in chat.'
            )}
          </li>
        ) : chatters === null ? (
          <li className="text-xs text-muted-foreground">
            {t(
              'auto.components.streamDesk.chattersHidden',
              'Twitch only shares the chatter list with the broadcaster and moderators.'
            )}
          </li>
        ) : chatters.length === 0 ? (
          <li className="text-xs text-muted-foreground">
            {t('auto.components.streamDesk.nobodyInChat', 'Nobody is in chat yet.')}
          </li>
        ) : (
          chatters.map((login) => (
            <li key={login} className="truncate py-0.5">
              <TwitchModChatterName login={login} />
            </li>
          ))
        )}
      </ul>
    </aside>
  )
})

function renderTwitchModActions(message: TwitchChatMessage): React.JSX.Element {
  return <TwitchModMessageActions message={message} />
}

function renderTwitchModAuthor(message: TwitchChatMessage): React.JSX.Element {
  return <TwitchModMessageAuthor message={message} />
}

/** Chat tab: Twitch chat (with YouTube merged in) plus live stats, agents and chatters beside it. */
export function StreamDeskChatTab({
  dashboard,
  youtubeMessages
}: {
  dashboard: StreamDeskDashboard | null
  youtubeMessages: readonly YouTubeChatMessage[]
}): React.JSX.Element {
  return (
    <TwitchModProvider>
      <div className="grid h-full min-h-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_18rem] md:grid-rows-1">
        <div className="flex min-h-0 flex-col text-base">
          <TwitchModToolbar />
          <div className="min-h-0 flex-1">
            <TwitchChatPanel
              messageActions={renderTwitchModActions}
              renderName={renderTwitchModAuthor}
              youtubeMessages={youtubeMessages}
            />
          </div>
        </div>
        <StreamDeskSidebar dashboard={dashboard} />
      </div>
    </TwitchModProvider>
  )
}
