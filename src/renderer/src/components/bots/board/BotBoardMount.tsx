import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BotRef } from '@/lib/bot-hosts'
import { BotBoardPanel } from './BotBoardPanel'
import { useBotBoardLayout } from './bot-board-room'
import { useBotBoard } from './use-bot-board'

/** A bot chat's board, mounted on the chat's root beside the conversation. Renders nothing for a
 *  bot without a board or a pane too narrow for both, which leaves the chat as any other. */
export function BotBoardMount({
  bot,
  isVisible,
  sendAsOwner
}: {
  bot: BotRef & { name: string }
  isVisible: boolean
  sendAsOwner: (text: string) => Promise<boolean>
}): React.JSX.Element {
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const [root, setRoot] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setRoot(anchorRef.current?.closest<HTMLElement>('[data-native-chat-root]') ?? null)
  }, [])
  const board = useBotBoard(bot, isVisible)
  const layout = useBotBoardLayout(root, board !== null)
  return (
    <>
      <span ref={anchorRef} hidden />
      {root && board && layout
        ? createPortal(
            <BotBoardPanel
              bot={bot}
              botName={bot.name}
              document={board.document}
              sendAsOwner={sendAsOwner}
              layout={layout}
            />,
            root
          )
        : null}
    </>
  )
}
