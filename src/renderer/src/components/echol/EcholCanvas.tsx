// A channel's canvas: its bots' boards (board.html), drawn in the chat visuals' sandbox.
import React from 'react'
import { EcholCanvasView } from './EcholCanvasView'
import { echolCanvasBotsWithBoards, useEcholCanvasBots } from './echol-canvas-bots'

/** Whether any bot in the channel has a board, so the header shows the Canvas tab. */
export function useEcholCanvasAvailable(channelId: string): boolean {
  return echolCanvasBotsWithBoards(useEcholCanvasBots(channelId)).length > 0
}

export function EcholCanvas({ channelId }: { channelId: string }): React.JSX.Element {
  return <EcholCanvasView canvas={useEcholCanvasBots(channelId)} />
}
