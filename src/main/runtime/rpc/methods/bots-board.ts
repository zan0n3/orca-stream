// A bot's board beside its chat: the page it wrote in its home, and the declared actions its buttons name.
import { join } from 'node:path'
import { BotBoardAct, BotBoardRead } from '../../../../shared/rpc-contract/bots-params'
import type { BotBoardActResult, BotBoardReadResult } from '../../../../shared/bots/bot-board'
import { botHomeFolder } from '../../../bots/bot-home'
import { botGetsBoard } from '../../../bots/board/bot-board-default'
import { readBotBoardFile } from '../../../bots/board/bot-board-file-read'
import {
  createBotBoardActionRunner,
  type BotBoardActionRunner
} from '../../../bots/board/bot-board-actions'
import { getProfileUserDataPath } from '../../../orca-profiles/profile-storage-paths'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'
import { ownerOnly } from './bots-caller-gates'

let runner: BotBoardActionRunner | null = null

function requireBot(context: RpcContext, botId: string) {
  context.runtime.bots.assertEnabled()
  const bot = context.runtime.bots.list().find((entry) => entry.id === botId)
  if (!bot) {
    throw new InvalidArgumentError('No such bot')
  }
  return bot
}

export const BOT_BOARD_METHODS = [
  defineMethod({
    name: 'bots.board.read',
    permission: 'workspace',
    share: 'not-shared',
    params: BotBoardRead,
    handler: async (params, context): Promise<BotBoardReadResult> => {
      const bot = requireBot(context, params.botId)
      const folder = botHomeFolder(bot)
      if (!(await botGetsBoard(bot, context.runtime.requireStore(), folder))) {
        return { board: false }
      }
      const read = await readBotBoardFile(folder, params.knownRevision)
      return read && 'unchanged' in read
        ? { board: true, ...read }
        : { board: true, document: read }
    }
  }),
  defineMethod({
    name: 'bots.board.act',
    permission: 'workspace',
    share: 'not-shared',
    params: BotBoardAct,
    handler: async (params, context): Promise<BotBoardActResult> => {
      // Why: an agent that could press its own button would approve its own command.
      ownerOnly(context, "Only your owner presses your board's buttons, in Orca.")
      const bot = requireBot(context, params.botId)
      runner ??= createBotBoardActionRunner({
        approvalsFile: join(getProfileUserDataPath(), 'bot-board-approvals.json')
      })
      return runner.act({
        botId: bot.id,
        folder: botHomeFolder(bot),
        name: params.action,
        approval: params.approval
      })
    }
  })
]
