// CONTRACT (owner: alerts agent). Results for the sidebar search box; picking one calls openEchol.
import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Hash, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { highlightedSearchSnippet } from '../right-sidebar/ai-vault/search/AiVaultSearchEvidence'
import { useEcholChannels } from './use-echol-channels'
import { openEchol } from './echol-navigation'
import { ECHOL_SEARCH_MIN_QUERY, type EcholSearchHit } from './echol-alerts-search-match'
import { useEcholAlertsSearch } from './use-echol-alerts-search'

const NOTE = 'px-2 pt-1 text-2xs text-muted-foreground'
const ROW =
  'flex w-full min-w-0 flex-col items-start gap-0.5 rounded-md px-2 py-1 text-left outline-none hover:bg-sidebar-accent data-[current=true]:bg-sidebar-accent'

type Pick = { key: string; channelId: string; threadId: string | null }

export function EcholSearchResults({
  query,
  onPicked
}: {
  query: string
  onPicked: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const locale = useIntlLocale()
  const { channels } = useEcholChannels()
  const bots = useBots()
  const search = useEcholAlertsSearch(channels, bots, query)
  const container = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<{ query: string; index: number }>({ query: '', index: 0 })
  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }),
    [locale]
  )

  const groups = search?.groups ?? []
  const picks: Pick[] = groups.flatMap((group) => [
    { key: `channel:${group.channel.id}`, channelId: group.channel.id, threadId: null },
    ...group.hits.map((hit) => ({
      key: `hit:${group.channel.id}:${hit.key}`,
      channelId: hit.channelId,
      threadId: hit.threadId
    }))
  ])
  const trimmed = query.trim()
  const activeIndex =
    active.query === trimmed ? Math.min(active.index, Math.max(0, picks.length - 1)) : 0
  const activeKey = picks[activeIndex]?.key ?? null

  const pick = (target: Pick): void => {
    openEchol(target.channelId, target.threadId ?? undefined)
    onPicked()
  }

  // The box is the shell's, so its arrow keys are read where they land: an input beside this list.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const scope = container.current?.parentElement
      const target = event.target
      if (
        !scope ||
        !(target instanceof HTMLElement) ||
        !scope.contains(target) ||
        !(target instanceof HTMLInputElement || container.current?.contains(target)) ||
        picks.length === 0
      ) {
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const step = event.key === 'ArrowDown' ? 1 : -1
        setActive({
          query: trimmed,
          index: (activeIndex + step + picks.length) % picks.length
        })
      } else if (event.key === 'Enter' && !event.isComposing) {
        const target = picks[activeIndex]
        if (target) {
          event.preventDefault()
          openEchol(target.channelId, target.threadId ?? undefined)
          onPicked()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [picks, activeIndex, trimmed, onPicked])

  useEffect(() => {
    if (activeKey) {
      container.current
        ?.querySelector(`[data-pick="${CSS.escape(activeKey)}"]`)
        ?.scrollIntoView({ block: 'nearest' })
    }
  }, [activeKey])

  if (!trimmed) {
    return null
  }
  if (!search) {
    return (
      <p className={NOTE}>
        {t(
          'echol.alerts.search.tooShort',
          'Type {{count}} or more characters to search messages.',
          {
            count: ECHOL_SEARCH_MIN_QUERY
          }
        )}
      </p>
    )
  }

  const hitLabel = (hit: EcholSearchHit): string =>
    hit.authorName ?? t('echol.alerts.search.you', 'You')

  return (
    <div
      ref={container}
      role="listbox"
      aria-label={t('echol.alerts.search.label', 'Channel search results')}
      className="flex min-w-0 flex-col gap-0.5 py-1"
    >
      {groups.map((group) => {
        const channelKey = `channel:${group.channel.id}`
        return (
          <div key={group.channel.id} role="group" className="flex min-w-0 flex-col gap-0.5">
            <button
              type="button"
              role="option"
              aria-selected={activeKey === channelKey}
              data-pick={channelKey}
              data-current={activeKey === channelKey}
              className={cn(ROW, 'flex-row items-center gap-1 text-[13px] font-medium')}
              onClick={() => pick({ key: channelKey, channelId: group.channel.id, threadId: null })}
            >
              <Hash className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{group.channel.name}</span>
            </button>
            {group.hits.map((hit) => {
              const key = `hit:${group.channel.id}:${hit.key}`
              return (
                <button
                  key={key}
                  type="button"
                  role="option"
                  aria-selected={activeKey === key}
                  data-pick={key}
                  data-current={activeKey === key}
                  className={cn(ROW, 'pl-6')}
                  onClick={() => pick({ key, channelId: hit.channelId, threadId: hit.threadId })}
                >
                  <span className="flex w-full min-w-0 items-baseline gap-1.5 text-2xs text-muted-foreground">
                    <span className="truncate font-medium">{hitLabel(hit)}</span>
                    {hit.threadId ? (
                      <span className="shrink-0">
                        {t('echol.alerts.search.inThread', 'in thread')}
                      </span>
                    ) : null}
                    {hit.at !== null ? (
                      <span className="ml-auto shrink-0">{dateFormat.format(hit.at)}</span>
                    ) : null}
                  </span>
                  <span className="line-clamp-2 w-full text-xs break-words">
                    {highlightedSearchSnippet(hit.snippet)}
                  </span>
                </button>
              )
            })}
          </div>
        )
      })}
      {search.pending ? (
        <p className={cn(NOTE, 'flex items-center gap-1.5')} role="status">
          <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
          {t('echol.alerts.search.searching', 'Searching messages…')}
        </p>
      ) : null}
      {search.failed ? (
        <p className={NOTE}>
          {t('echol.alerts.search.failed', "Couldn't search channel messages.")}{' '}
          <Button variant="link" size="inlineText" onClick={search.retry}>
            {t('echol.alerts.search.retry', 'Try again')}
          </Button>
        </p>
      ) : null}
      {!search.pending && !search.failed && groups.length === 0 ? (
        <p className={NOTE}>{t('echol.alerts.search.empty', 'No channels or messages match.')}</p>
      ) : null}
    </div>
  )
}
