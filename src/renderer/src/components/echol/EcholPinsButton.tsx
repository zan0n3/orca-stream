// Channel header toggle for the pinned panel, with the channel's pin count.
import { Pin } from 'lucide-react'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useEcholPins } from './echol-pins-store'

export function EcholPinsButton({
  channelId,
  open,
  onOpenChange
}: {
  channelId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const count = useEcholPins(channelId).length
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toggle
          variant="segmented"
          size="xs"
          aria-label={t('echol.pins.toggleLabel', 'Pinned messages: {{count}}', { count })}
          pressed={open}
          onPressedChange={onOpenChange}
        >
          <Pin className="size-3.5" />
          {count > 0 ? <span className="tabular-nums">{count}</span> : null}
        </Toggle>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {t('echol.pins.title', 'Pinned')}
      </TooltipContent>
    </Tooltip>
  )
}
