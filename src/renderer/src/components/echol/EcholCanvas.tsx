// CONTRACT (owner: canvas agent). A channel's canvas: its bots' boards (board.html), drawn natively.
import React from 'react'

/** Whether any bot in the channel has a board, so the header shows the Canvas tab. */
export function useEcholCanvasAvailable(_channelId: string): boolean {
  return false
}

export function EcholCanvas(_props: { channelId: string }): React.JSX.Element | null {
  return null
}
