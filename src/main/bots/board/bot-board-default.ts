// Which bots get a board: one that wrote the page, or one with a workspace of a project the
// owner listed (Settings: botBoardProjects), which shows an empty board until it writes one.
import { botHasBoardProjectWorkspace } from '../../../shared/bots/bot-board'
import type { Bot } from '../../../shared/bot-types'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import type { Repo } from '../../../shared/repository/repo-types'
import type { WorkspaceLineage } from '../../../shared/worktree/lineage-types'
import {
  folderWorkspaceKey,
  type WorkspaceKey
} from '../../../shared/workspace/identity/workspace-scope'
import { botHomeFolder } from '../bot-home'
import { botBoardFileExists } from './bot-board-file-read'

export type BotBoardWorld = {
  getRepos: () => readonly Pick<Repo, 'id' | 'displayName' | 'path'>[]
  getAllWorkspaceLineage?: () => Readonly<Record<WorkspaceKey, WorkspaceLineage>>
  getSettings: () => Pick<GlobalSettings, 'botBoardProjects'>
}

export async function botGetsBoard(
  bot: Pick<Bot, 'folder' | 'folderWorkspaceId'>,
  world: BotBoardWorld,
  folder: string = botHomeFolder(bot)
): Promise<boolean> {
  return (
    botHasBoardProjectWorkspace({
      homeKey: folderWorkspaceKey(bot.folderWorkspaceId),
      lineage: world.getAllWorkspaceLineage?.() ?? {},
      repos: world.getRepos(),
      projects: world.getSettings().botBoardProjects ?? []
    }) || botBoardFileExists(folder)
  )
}
