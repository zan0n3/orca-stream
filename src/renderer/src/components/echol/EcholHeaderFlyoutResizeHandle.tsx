import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'

/** The thread flyout's left edge: drag to resize. */
export function EcholHeaderFlyoutResizeHandle({
  isResizing,
  onResizeStart
}: {
  isResizing: boolean
  onResizeStart: React.MouseEventHandler<HTMLDivElement>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('echol.header.resizeThreads', 'Resize thread pane')}
      className={cn(
        'group absolute inset-y-0 -left-1.5 z-20 flex w-3 cursor-col-resize justify-center',
        isResizing && 'bg-ring/10'
      )}
      onMouseDown={onResizeStart}
    >
      <div
        className={cn(
          'h-full w-px bg-transparent transition-colors group-hover:bg-ring/50',
          isResizing && 'bg-ring'
        )}
      />
    </div>
  )
}
