import React from 'react'
import echolIconUrl from '@/assets/echol/echol-icon.png'
import { cn } from '@/lib/class-names'

/** Echol's app picture, for the rail, the nav row and the sidebar's workspace header. */
export function EcholAppIcon({
  size,
  className
}: {
  size: number
  className?: string
}): React.JSX.Element {
  return (
    <img
      src={echolIconUrl}
      alt=""
      aria-hidden
      draggable={false}
      width={size}
      height={size}
      className={cn('shrink-0 object-cover', className)}
      // An app-icon squircle at every size, from rail glyph to header.
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.25) }}
    />
  )
}
