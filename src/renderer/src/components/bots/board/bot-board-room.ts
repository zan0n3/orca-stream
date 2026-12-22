import { useEffect, useState } from 'react'

/** The chat keeps its column and gutters; the board takes the rest, when that is at least this wide. */
const BOT_BOARD_MIN_WIDTH_PX = 480
const BOT_BOARD_CHAT_GUTTERS_PX = 88
const BOT_BOARD_EDGE_PX = 12

/** The chat column the board sits beside: the chat's `--chat-content-max-width` (see bot-board.css). */
export type BotBoardLayout = '46rem' | '60rem' | 'none'

function measureBotBoardLayout(root: HTMLElement): BotBoardLayout | null {
  const width = root.getBoundingClientRect().width
  const column = getComputedStyle(root).getPropertyValue('--chat-content-max-width').trim()
  const layout: BotBoardLayout = column === '60rem' || column === 'none' ? column : '46rem'
  const remPx = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  const chatWidth =
    layout === 'none' ? width / 2 : Number.parseFloat(layout) * remPx + BOT_BOARD_CHAT_GUTTERS_PX
  return width - chatWidth - BOT_BOARD_EDGE_PX >= BOT_BOARD_MIN_WIDTH_PX ? layout : null
}

/** How the chat root splits for a board, or null when it is too narrow for both (or shows none). */
export function useBotBoardLayout(
  root: HTMLElement | null,
  enabled: boolean
): BotBoardLayout | null {
  const [measured, setMeasured] = useState<{ root: HTMLElement; layout: BotBoardLayout | null }>()
  useEffect(() => {
    if (!enabled || !root) {
      return
    }
    const measure = (): void => {
      const layout = measureBotBoardLayout(root)
      setMeasured((previous) =>
        previous?.root === root && previous.layout === layout ? previous : { root, layout }
      )
    }
    measure()
    // Also the chat's own width setting, which the root carries in its style.
    const resized = new ResizeObserver(measure)
    resized.observe(root)
    const restyled = new MutationObserver(measure)
    restyled.observe(root, { attributes: true, attributeFilter: ['style'] })
    return () => {
      resized.disconnect()
      restyled.disconnect()
    }
  }, [enabled, root])
  return enabled && measured?.root === root ? measured.layout : null
}
