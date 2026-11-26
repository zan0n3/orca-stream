import React from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'

/** The drag edge on the sidebar's right border; a hairline that lights up while hovered or dragged. */
export function EcholSidebarResizeHandle({
  resizing,
  onResizeStart
}: {
  resizing: boolean
  onResizeStart: (event: React.MouseEvent) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('echol.sidebar.resize', 'Resize sidebar')}
      onMouseDown={onResizeStart}
      className="group/resize absolute top-0 -right-1.5 z-20 flex h-full w-3 cursor-col-resize justify-center"
    >
      <div
        className={cn(
          'h-full w-px bg-transparent transition-colors group-hover/resize:bg-ring/60',
          resizing && 'bg-ring'
        )}
      />
    </div>
  )
}
