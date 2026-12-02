// The buttons of a bot's board: each names an action the bot declared beside the page. A command
// runs only once its owner approved exactly that command and folder, and never twice at once.
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { spawnProcess } from '@orca/process-host'
import {
  BOT_BOARD_ACTIONS_FILE,
  BOT_BOARD_ACTIONS_MAX_BYTES,
  parseBotBoardActions,
  type BotBoardAction,
  type BotBoardActResult
} from '../../../shared/bots/bot-board'
import { readBotHomeSibling } from './bot-board-file-read'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

export async function readBotBoardActions(folder: string): Promise<BotBoardAction[]> {
  const bytes = await readBotHomeSibling(
    folder,
    BOT_BOARD_ACTIONS_FILE,
    BOT_BOARD_ACTIONS_MAX_BYTES
  )
  return bytes ? parseBotBoardActions(bytes.toString('utf8')) : []
}

/** Names exactly one command in one folder: an edited declaration needs a new approval. */
export function botBoardApprovalKey(command: readonly string[], cwd: string): string {
  return createHash('sha256')
    .update(JSON.stringify([command, cwd]))
    .digest('hex')
}

const Approvals = lazyZodSchema(() => z.record(z.string(), z.record(z.string(), z.string())))

async function readApprovals(file: string): Promise<z.infer<typeof Approvals>> {
  try {
    return Approvals.parse(JSON.parse(await readFile(file, 'utf8')))
  } catch {
    return {}
  }
}

/** What the runner needs of a started child. */
export type BotBoardChild = {
  once(event: 'spawn' | 'exit', listener: () => void): unknown
  once(event: 'error', listener: (error: Error) => void): unknown
  unref(): void
}

export type BotBoardActionRunner = {
  act: (input: {
    botId: string
    folder: string
    name: string
    /** The approval a `needs-approval` answer offered, once the owner agreed to it. */
    approval?: string
  }) => Promise<BotBoardActResult>
}

/** `approvalsFile` lives outside every bot's home: only the owner's click writes it. */
export function createBotBoardActionRunner(deps: {
  approvalsFile: string
  spawn?: (spec: { program: string; args: string[]; cwd: string }) => BotBoardChild
}): BotBoardActionRunner {
  const running = new Map<string, BotBoardChild>()
  const spawn =
    deps.spawn ??
    ((spec) => spawnProcess({ ...spec, detached: true, stdio: 'ignore', timeoutMs: null }))

  return {
    act: async ({ botId, folder, name, approval }) => {
      const action = (await readBotBoardActions(folder)).find((entry) => entry.name === name)
      if (!action) {
        return { status: 'unknown-action' }
      }
      if ('message' in action) {
        return { status: 'message', text: action.message }
      }
      const command = [...action.command]
      const cwd = action.cwd
        ? isAbsolute(action.cwd)
          ? action.cwd
          : resolve(folder, action.cwd)
        : folder
      const key = botBoardApprovalKey(command, cwd)
      const approvals = await readApprovals(deps.approvalsFile)
      if (approvals[botId]?.[name] !== key) {
        if (approval !== key) {
          return { status: 'needs-approval', command, cwd, approval: key }
        }
        approvals[botId] = { ...approvals[botId], [name]: key }
        await mkdir(dirname(deps.approvalsFile), { recursive: true })
        await writeFile(deps.approvalsFile, JSON.stringify(approvals, null, 2), { mode: 0o600 })
      }
      const runKey = `${botId}\n${name}`
      if (running.has(runKey)) {
        return { status: 'running' }
      }
      if (
        !(await stat(cwd).then(
          (stats) => stats.isDirectory(),
          () => false
        ))
      ) {
        return { status: 'failed', reason: `No such folder: ${cwd}` }
      }
      // A program named by a relative path is the one in the action's folder.
      const program =
        /[\\/]/.test(command[0]) && !isAbsolute(command[0]) ? join(cwd, command[0]) : command[0]
      return new Promise<BotBoardActResult>((settle) => {
        let child: BotBoardChild
        try {
          child = spawn({ program, args: command.slice(1), cwd })
        } catch (error) {
          settle({
            status: 'failed',
            reason: error instanceof Error ? error.message : String(error)
          })
          return
        }
        running.set(runKey, child)
        const ended = (): void => {
          if (running.get(runKey) === child) {
            running.delete(runKey)
          }
        }
        child.once('exit', ended)
        child.once('error', (error) => {
          ended()
          settle({ status: 'failed', reason: error.message })
        })
        child.once('spawn', () => {
          child.unref()
          settle({ status: 'started' })
        })
      })
    }
  }
}
