// A channel's pinned messages, newest first: the Pins tab, full width, and its copy in channel details.
import { Copy, MessagesSquare, Pin, PinOff } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { useBots } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import { BotAvatar, BotAvatarTile } from '../bots/BotAvatar'
import { BotItemClampedText } from '../bots/items/BotItemClampedText'
import { botInitial } from '../../../../shared/bots/bot-avatar-fallback'
import type { Bot } from '../../../../shared/bot-types'
import type { EcholPin } from '../../../../shared/echol/echol-pins'
import { unpinEcholMessage, useEcholPins } from './echol-pins-store'

const PIN_TIME: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }

export function EcholPinnedPanel({
  channelId,
  onOpenThread,
  className
}: {
  channelId: string
  /** Opens the thread a pin came from. */
  onOpenThread?: (threadId: string) => void
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const pins = useEcholPins(channelId)
  const bots = useBots()
  if (pins.length === 0) {
    return (
      <div
        className={cn(
          'flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center',
          className
        )}
      >
        <Pin className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">
          {t('echol.pins.empty', "Pin a bot's answer to keep it here.")}
        </p>
      </div>
    )
  }
  return (
    <ul
      aria-label={t('echol.pins.title', 'Pinned')}
      className={cn('scrollbar-sleek min-h-0 flex-1 overflow-y-auto py-2', className)}
    >
      {pins.map((pin) => (
        <EcholPinnedItem
          key={pin.id}
          pin={pin}
          bot={pin.botId ? bots.find((entry) => entry.id === pin.botId) : undefined}
          onOpenThread={onOpenThread}
        />
      ))}
    </ul>
  )
}

function EcholPinnedItem({
  pin,
  bot,
  onOpenThread
}: {
  pin: EcholPin
  bot: Bot | undefined
  onOpenThread?: (threadId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const copy = (): void => {
    void window.api.ui
      .writeClipboardText(pin.text)
      .then(() => toast.success(t('echol.pins.copied', 'Copied')))
  }
  const threadId = pin.threadId
  return (
    <li className="group/pin flex gap-3 px-5 py-2.5 hover:bg-accent/50">
      {bot ? (
        <BotAvatar bot={bot} className="mt-0.5 size-9" />
      ) : (
        <BotAvatarTile
          fallback={botInitial(pin.authorName)}
          src={null}
          className="mt-0.5 size-9 text-sm"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="min-w-0 truncate text-sm font-semibold text-foreground">
            {pin.authorName}
          </span>
          <time
            dateTime={new Date(pin.sourceAt).toISOString()}
            className="shrink-0 text-xs text-muted-foreground"
          >
            {uiDateTimeFormat(PIN_TIME, intlLocale).format(pin.sourceAt)}
          </time>
        </div>
        <BotItemClampedText
          text={pin.text}
          clampClassName="max-h-[152px]"
          fade
          className="mt-0.5"
        />
        <div className="mt-1 flex items-center gap-1">
          <Button variant="ghost" size="xs" onClick={copy}>
            <Copy />
            {t('echol.pins.copy', 'Copy')}
          </Button>
          {threadId && onOpenThread ? (
            <Button variant="ghost" size="xs" onClick={() => onOpenThread(threadId)}>
              <MessagesSquare />
              {t('echol.header.pinOpenThread', 'Open thread')}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => void unpinEcholMessage(pin.channelId, pin.id)}
          >
            <PinOff />
            {t('echol.pins.unpin', 'Unpin')}
          </Button>
        </div>
      </div>
    </li>
  )
}
