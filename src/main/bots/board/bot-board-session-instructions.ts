// A bot session's launch instructions, with the board line for a bot whose chat shows a board.
import type { Bot } from '../../../shared/bot-types'
import { createBotSessionInstructionsResolver } from '../bot-session-instructions'
import { botGetsBoard, type BotBoardWorld } from './bot-board-default'

// The host's own store also carries settings and lineage; one without settings shows no board.
type BoardStore = Pick<BotBoardWorld, 'getRepos'> & Partial<BotBoardWorld>

export function createBotBoardSessionInstructionsResolver(
  context: Parameters<typeof createBotSessionInstructionsResolver>[0],
  deps: { store: () => Pick<BotBoardWorld, 'getRepos'>; imessageBotId?: () => string | null },
  botById: (botId: string) => Pick<Bot, 'folder' | 'folderWorkspaceId'> | undefined
): ReturnType<typeof createBotSessionInstructionsResolver> {
  return createBotSessionInstructionsResolver(
    context,
    deps.imessageBotId,
    async (botId, launchDirectory) => {
      const store: BoardStore = deps.store()
      const bot = botById(botId)
      const { getSettings } = store
      return bot !== undefined && getSettings !== undefined
        ? botGetsBoard(
            bot,
            {
              getRepos: () => store.getRepos(),
              getAllWorkspaceLineage: () => store.getAllWorkspaceLineage?.() ?? {},
              getSettings
            },
            launchDirectory
          )
        : false
    }
  )
}
