import { useCallback, useState } from 'react'
import { Loader2, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openBotHomeTab } from '@/lib/bot-catalog'
import { useNow } from '@/lib/window-activity/use-now'
import { botRefKey } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import { BotAvatar } from '../bots/BotAvatar'
import { BotBoardPanel } from '../bots/board/BotBoardPanel'
import { echolCanvasBotsWithBoards, type EcholCanvasBots } from './echol-canvas-bots'

const DAY_MS = 24 * 60 * 60 * 1000

function EcholCanvasNotice({
  title,
  description,
  busy
}: {
  title: string
  description?: string
  busy?: boolean
}): React.JSX.Element {
  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-2 p-8 text-center">
      {busy ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : null}
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
    </div>
  )
}

function EcholCanvasUpdated({ at }: { at: number }): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const date = new Date(at)
  const recent = Math.abs(useNow(60_000) - at) < DAY_MS
  const when = new Intl.DateTimeFormat(
    locale,
    recent ? { hour: 'numeric', minute: '2-digit' } : { dateStyle: 'medium', timeStyle: 'short' }
  ).format(date)
  return (
    <time
      dateTime={date.toISOString()}
      title={new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short' }).format(
        date
      )}
      className="shrink-0 truncate text-xs text-muted-foreground"
    >
      {t('echol.canvas.updated', 'Updated {{time}}', { time: when })}
    </time>
  )
}

function EcholCanvasSwitcher({
  bots,
  selectedKey,
  onSelect
}: {
  bots: readonly Bot[]
  selectedKey: string
  onSelect: (key: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex h-10 shrink-0 items-center overflow-x-auto border-b border-border px-3 scrollbar-none">
      <ToggleGroup
        type="single"
        size="xs"
        variant="segmented"
        spacing={1}
        aria-label={t('echol.canvas.switcher', 'Canvases')}
        value={selectedKey}
        onValueChange={(key) => {
          if (key) {
            onSelect(key)
          }
        }}
      >
        {bots.map((bot) => (
          <ToggleGroupItem key={botRefKey(bot)} value={botRefKey(bot)}>
            <span className="flex min-w-0 items-center gap-1.5">
              <BotAvatar bot={bot} className="size-4 shrink-0 rounded text-3xs" />
              <span className="max-w-40 truncate">{bot.name}</span>
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

/** A channel's canvas: each member bot's board, one at a time, filling the pane. */
export function EcholCanvasView({ canvas }: { canvas: EcholCanvasBots }): React.JSX.Element {
  const t = useTranslate()
  const [chosenKey, setChosenKey] = useState<string | null>(null)
  const withBoards = echolCanvasBotsWithBoards(canvas)
  const bot =
    withBoards.find((entry) => botRefKey(entry) === chosenKey) ??
    withBoards.find((entry) => botRefKey(entry) === canvas.replyingKey) ??
    withBoards[0]
  // A message action lands in the bot's Home Chat as an unsent draft: the owner sends it.
  const draftInChat = useCallback(
    (text: string) => (bot ? openBotHomeTab(bot, { draft: text }) : Promise.resolve(false)),
    [bot]
  )

  if (!bot) {
    const states = canvas.bots.map((member) => canvas.boards.get(botRefKey(member))?.status)
    if (states.some((status) => status === 'loading' || status === undefined)) {
      return <EcholCanvasNotice busy title={t('echol.canvas.loading', 'Loading canvas…')} />
    }
    if (states.length > 0 && states.every((status) => status === 'failed')) {
      return (
        <EcholCanvasNotice
          title={t('echol.canvas.failedTitle', 'Couldn’t load the canvas')}
          description={t(
            'echol.canvas.failedDescription',
            'This channel’s bots couldn’t be reached. Orca keeps trying.'
          )}
        />
      )
    }
    return (
      <EcholCanvasNotice
        title={t('echol.canvas.noneTitle', 'No canvas in this channel')}
        description={t(
          'echol.canvas.noneDescription',
          'A bot’s canvas is the board.html it keeps in its home. When a bot in this channel writes one, it shows here.'
        )}
      />
    )
  }

  const state = canvas.boards.get(botRefKey(bot))
  const document = state?.status === 'board' ? state.view.document : null
  const name = bot.name
  return (
    <section
      aria-label={t('echol.canvas.title', '{{name}}’s canvas', { name })}
      className="flex h-full min-h-0 w-full min-w-0 flex-col bg-background"
    >
      {withBoards.length > 1 ? (
        <EcholCanvasSwitcher
          bots={withBoards}
          selectedKey={botRefKey(bot)}
          onSelect={setChosenKey}
        />
      ) : null}
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-4">
        <BotAvatar bot={bot} className="size-5 shrink-0 rounded text-2xs" />
        <h2 className="min-w-0 truncate text-sm font-semibold">
          {t('echol.canvas.title', '{{name}}’s canvas', { name })}
        </h2>
        {document?.updatedAt ? <EcholCanvasUpdated at={document.updatedAt} /> : null}
        <Button
          variant="ghost"
          size="xs"
          className="ml-auto shrink-0"
          onClick={() => void openBotHomeTab(bot)}
        >
          <MessageSquare />
          {t('echol.canvas.openChat', 'Open in {{name}}’s chat', { name })}
        </Button>
      </header>
      <BotBoardPanel
        key={botRefKey(bot)}
        bot={bot}
        botName={name}
        document={document}
        sendAsOwner={draftInChat}
        className="min-h-0 w-full flex-1"
        empty={
          <EcholCanvasNotice
            title={t('echol.canvas.emptyTitle', '{{name}} hasn’t written its canvas yet', {
              name
            })}
            description={t(
              'echol.canvas.emptyDescription',
              'It shows here as soon as {{name}} writes board.html in its home.',
              { name }
            )}
          />
        }
      />
    </section>
  )
}
