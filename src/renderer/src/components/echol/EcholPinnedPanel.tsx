// Right-side list of a channel's pinned messages, newest first.
import { Copy, CornerUpLeft, PinOff } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { useBots } from '@/lib/bot-catalog'
import { BotAvatar, BotAvatarTile } from '../bots/BotAvatar'
import { BotItemClampedText } from '../bots/items/BotItemClampedText'
import { botInitial } from '../../../../shared/bots/bot-avatar-fallback'
import type { Bot } from '../../../../shared/bot-types'
import type { EcholPin } from '../../../../shared/echol/echol-pins'
import { unpinEcholMessage, useEcholPins } from './echol-pins-store'

const PIN_TIME: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }

export function EcholPinnedPanel({
  channelId,
  onJump
}: {
  channelId: string
  onJump?: (at: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const pins = useEcholPins(channelId)
  const bots = useBots()
  return (
    <aside
      aria-label={t('echol.pins.title', 'Pinned')}
      className="flex h-full w-80 shrink-0 flex-col border-l border-border bg-background"
    >
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
        <h2 className="text-[13px] font-semibold text-foreground">
          {t('echol.pins.title', 'Pinned')}
        </h2>
        {pins.length > 0 ? (
          <span className="text-xs text-muted-foreground tabular-nums">{pins.length}</span>
        ) : null}
      </div>
      {pins.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-muted-foreground">
          {t('echol.pins.empty', "Pin a bot's answer to keep it here.")}
        </p>
      ) : (
        <ul className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
          {pins.map((pin) => (
            <EcholPinnedItem
              key={pin.id}
              pin={pin}
              bot={pin.botId ? bots.find((entry) => entry.id === pin.botId) : undefined}
              onJump={onJump}
            />
          ))}
        </ul>
      )}
    </aside>
  )
}

function EcholPinnedItem({
  pin,
  bot,
  onJump
}: {
  pin: EcholPin
  bot: Bot | undefined
  onJump?: (at: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const copy = (): void => {
    void window.api.ui
      .writeClipboardText(pin.text)
      .then(() => toast.success(t('echol.pins.copied', 'Copied')))
  }
  return (
    <li className="border-b border-border px-3 py-2.5">
      <div className="flex items-center gap-2">
        {bot ? (
          <BotAvatar bot={bot} className="size-5" />
        ) : (
          <BotAvatarTile fallback={botInitial(pin.authorName)} src={null} className="size-5" />
        )}
        <span className="min-w-0 truncate text-[13px] font-medium text-foreground">
          {pin.authorName}
        </span>
        <time
          dateTime={new Date(pin.sourceAt).toISOString()}
          className="ml-auto shrink-0 text-xs text-muted-foreground"
        >
          {uiDateTimeFormat(PIN_TIME, intlLocale).format(pin.sourceAt)}
        </time>
      </div>
      <BotItemClampedText text={pin.text} clampClassName="max-h-[152px]" fade className="mt-1.5" />
      <div className="mt-1.5 flex items-center gap-1">
        <Button variant="ghost" size="xs" onClick={copy}>
          <Copy />
          {t('echol.pins.copy', 'Copy')}
        </Button>
        {onJump ? (
          <Button variant="ghost" size="xs" onClick={() => onJump(pin.sourceAt)}>
            <CornerUpLeft />
            {t('echol.pins.jump', 'Jump')}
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
    </li>
  )
}
