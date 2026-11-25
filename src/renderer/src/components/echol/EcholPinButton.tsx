// Pin/unpin toggle for one message's hover actions.
import { Pin, PinOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { pinEcholMessage, unpinEcholMessage, useEcholPinFor } from './echol-pins-store'

export function EcholPinButton({
  channelId,
  threadId,
  message
}: {
  channelId: string
  threadId: string | null
  message: { authorName: string; botId: string | null; text: string; at: number }
}): React.JSX.Element {
  const t = useTranslate()
  const pin = useEcholPinFor(channelId, { authorName: message.authorName, sourceAt: message.at })
  const label = pin ? t('echol.pins.unpin', 'Unpin') : t('echol.pins.pin', 'Pin')
  const toggle = (): void => {
    if (pin) {
      void unpinEcholMessage(channelId, pin.id)
      return
    }
    void pinEcholMessage({
      channelId,
      threadId,
      authorName: message.authorName,
      botId: message.botId,
      text: message.text,
      sourceAt: message.at
    })
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          aria-pressed={pin !== undefined}
          disabled={!pin && message.text.trim() === ''}
          onClick={toggle}
        >
          {pin ? <PinOff /> : <Pin />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
