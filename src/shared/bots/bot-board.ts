// A bot's board: a page it writes in its home, shown beside its chat, with buttons that name
// actions the bot declared in a file beside it. The page never supplies a command.
import { z } from 'zod'
import type { Repo } from '../repository/repo-types'
import { getRepoIdFromWorktreeId } from '../worktree/id'
import { parseWorkspaceKey } from '../workspace/identity/workspace-scope'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** The page, in the bot's home. Read like a chat visual: one regular UTF-8 file, 512 KiB at most. */
export const BOT_BOARD_FILE = 'board.html'
/** The actions its buttons may name, beside it. */
export const BOT_BOARD_ACTIONS_FILE = 'board-actions.json'
export const BOT_BOARD_ACTIONS_MAX_BYTES = 64 * 1024
export const BOT_BOARD_MAX_ACTIONS = 16

/** Pictures beside the page that `<img src="name.png">` may name; the host inlines them. */
export const BOT_BOARD_IMAGE_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp'
}
export const BOT_BOARD_IMAGE_MAX_BYTES = 2 * 1024 * 1024
export const BOT_BOARD_IMAGES_MAX_BYTES = 6 * 1024 * 1024
export const BOT_BOARD_MAX_IMAGES = 12

const IMAGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const IMAGE_SRC = /(<img\b[^>]*?\ssrc\s*=\s*)(["'])([^"'<>]+)\2/gi

/** The picture type of a bare file name beside the page; null for a path, a URL or another type. */
export function botBoardImageType(name: string): string | null {
  if (!IMAGE_NAME.test(name) || name.includes('..')) {
    return null
  }
  return BOT_BOARD_IMAGE_TYPES[name.slice(name.lastIndexOf('.') + 1).toLowerCase()] ?? null
}

/** The pictures beside the page that its `<img>` tags name, in order, each once. */
export function botBoardImageNames(html: string): string[] {
  const names = new Set<string>()
  for (const match of html.matchAll(IMAGE_SRC)) {
    if (botBoardImageType(match[3]) !== null) {
      names.add(match[3])
    }
  }
  return [...names].slice(0, BOT_BOARD_MAX_IMAGES)
}

/** The page with each named picture's `src` replaced by its data: URL; others stay as written. */
export function withBotBoardImages(html: string, urls: ReadonlyMap<string, string>): string {
  return html.replace(IMAGE_SRC, (whole, before: string, quote: string, name: string) => {
    const url = urls.get(name)
    return url ? `${before}${quote}${url}${quote}` : whole
  })
}

const ActionName = lazyZodSchema(() => z.string().regex(/^[a-z0-9][a-z0-9_-]{0,31}$/))

const BotBoardActionSchema = lazyZodSchema(() =>
  z.union([
    z
      .object({
        name: ActionName,
        label: z.string().trim().min(1).max(60).optional(),
        /** The program and its arguments, run without a shell on the bot's computer. */
        command: z.array(z.string().min(1).max(1024)).min(1).max(32),
        /** Where it runs: absolute, or relative to the bot's home (the default). */
        cwd: z.string().min(1).max(1024).optional()
      })
      .strict(),
    z
      .object({
        name: ActionName,
        label: z.string().trim().min(1).max(60).optional(),
        /** Sent to the bot's chat as its owner's message. */
        message: z.string().trim().min(1).max(2000)
      })
      .strict()
  ])
)

export type BotBoardAction = z.infer<typeof BotBoardActionSchema>

/** The declared actions of a board-actions.json text, first of each name; none when it is not valid. */
export function parseBotBoardActions(text: string): BotBoardAction[] {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return []
  }
  const parsed = z
    .object({ actions: z.array(z.unknown()).max(BOT_BOARD_MAX_ACTIONS) })
    .safeParse(json)
  if (!parsed.success) {
    return []
  }
  const actions = new Map<string, BotBoardAction>()
  for (const entry of parsed.data.actions) {
    const action = BotBoardActionSchema.safeParse(entry)
    if (action.success && !actions.has(action.data.name)) {
      actions.set(action.data.name, action.data)
    }
  }
  return [...actions.values()]
}

export type BotBoardDocument = {
  revision: string
  html: string
  /** When the page or a picture it shows last changed (ms); older hosts send none. */
  updatedAt?: number
}

/** `board: false`: this bot has no board, and its chat is laid out as any other. */
export type BotBoardReadResult =
  | { board: false }
  | { board: true; document: BotBoardDocument | null }
  | { board: true; unchanged: true; revision: string }

export type BotBoardActResult =
  /** The command started. */
  | { status: 'started' }
  /** Its last start is still running; nothing new started. */
  | { status: 'running' }
  /** The owner has not approved this command yet; `approval` approves exactly it. */
  | { status: 'needs-approval'; command: string[]; cwd: string; approval: string }
  /** A chat message for the client to send as the owner. */
  | { status: 'message'; text: string }
  | { status: 'unknown-action' }
  | { status: 'failed'; reason: string }

/** Project names as the setting stores them: trimmed, unique without case, a bounded list. */
export function normalizeBotBoardProjects(value: unknown): string[] {
  const names = new Map<string, string>()
  for (const entry of Array.isArray(value) ? value : []) {
    const name = typeof entry === 'string' ? entry.trim().slice(0, 200) : ''
    if (name && !names.has(name.toLowerCase())) {
      names.set(name.toLowerCase(), name)
    }
  }
  return [...names.values()].slice(0, 50)
}

function pathBaseName(path: string): string {
  return (
    path
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .pop() ?? ''
  )
}

/** Whether a workspace under the bot's home belongs to one of the named projects (a project's
 *  name or its folder's name, without case). */
export function botHasBoardProjectWorkspace(input: {
  homeKey: string
  lineage: Readonly<Record<string, { childWorkspaceKey: string; parentWorkspaceKey: string }>>
  repos: readonly Pick<Repo, 'id' | 'displayName' | 'path'>[]
  projects: readonly string[]
}): boolean {
  const wanted = new Set(
    normalizeBotBoardProjects(input.projects).map((name) => name.toLowerCase())
  )
  if (wanted.size === 0) {
    return false
  }
  const boardRepos = new Set(
    input.repos
      .filter(
        (repo) =>
          wanted.has(repo.displayName.trim().toLowerCase()) ||
          wanted.has(pathBaseName(repo.path).toLowerCase())
      )
      .map((repo) => repo.id)
  )
  return Object.values(input.lineage).some((record) => {
    if (record.parentWorkspaceKey !== input.homeKey) {
      return false
    }
    const child = parseWorkspaceKey(record.childWorkspaceKey)
    return child?.type === 'worktree' && boardRepos.has(getRepoIdFromWorktreeId(child.worktreeId))
  })
}

/** What the page posts when a button naming an action is pressed, and what the host answers. */
export const BOT_BOARD_ACTION_MESSAGE = 'orca-board-action'
export const BOT_BOARD_ACTION_SETTLED_MESSAGE = 'orca-board-action-settled'

/** The action a board frame's message names; null for anything else. */
export function readBotBoardActionMessage(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('type' in data) || !('action' in data)) {
    return null
  }
  return data.type === BOT_BOARD_ACTION_MESSAGE &&
    typeof data.action === 'string' &&
    ActionName.safeParse(data.action).success
    ? data.action
    : null
}

// The prototype board's look: headings, status rows with chips, columns, lists and pictures.
const BOARD_CSS = `html{background:var(--card);color:var(--card-foreground)}
body{padding:18px 20px;font-size:14px;line-height:1.45}
h2{font-size:17px;margin:0 0 2px}
h3{font-size:12px;margin:16px 0 6px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted-foreground)}
.sub{color:var(--muted-foreground);margin-bottom:10px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:4px 28px}
.row{display:flex;gap:10px;align-items:baseline;padding:5px 0;border-bottom:1px solid var(--border)}
.row b{flex:none;min-width:26px}.row span{flex:1}
.chip{flex:none;font-size:11px;font-style:normal;padding:1px 8px;border-radius:999px;border:1px solid var(--border);white-space:nowrap}
.ok{background:#1f7a4d;color:#fff;border-color:transparent}
.wip{background:#b7791f;color:#fff;border-color:transparent}
.bad{background:var(--destructive);color:#fff;border-color:transparent}
img{display:block;max-width:100%;border-radius:8px;border:1px solid var(--border);margin-top:6px}
ul{margin:4px 0 0;padding-left:18px}li{margin:2px 0}
code{font-size:12px}
button{font:inherit;color:var(--primary-foreground);background:var(--primary);border:0;border-radius:8px;padding:6px 14px;cursor:pointer}
button:disabled{opacity:.6;cursor:default}`

// Plain ES5, before anything the page loads. A press only names an action; the host decides what runs.
function actionScript(starting: string): string {
  const constants = JSON.stringify({
    act: BOT_BOARD_ACTION_MESSAGE,
    settled: BOT_BOARD_ACTION_SETTLED_MESSAGE,
    starting
  })
  return `(function () {
'use strict'
var C = ${constants}
var busy = {}
function settle(name) {
  var held = busy[name]
  if (!held) return
  delete busy[name]
  clearTimeout(held.timer)
  held.node.disabled = false
  held.node.textContent = held.text
}
document.addEventListener('click', function (event) {
  var node = event.target
  while (node && node.nodeType !== 1) node = node.parentNode
  var button = node && node.closest ? node.closest('[data-action]') : null
  if (!button || button.disabled || !event.isTrusted) return
  var name = button.getAttribute('data-action') || ''
  if (busy[name]) return
  event.preventDefault()
  busy[name] = { node: button, text: button.textContent, timer: setTimeout(function () { settle(name) }, 30000) }
  button.disabled = true
  button.textContent = C.starting
  try { window.parent.postMessage({ type: C.act, action: name }, '*') } catch (_) { settle(name) }
}, true)
window.addEventListener('message', function (event) {
  var data = event.data
  if (event.source !== window.parent || !data || data.type !== C.settled) return
  settle(String(data.action))
})
})()`
}

/** The page as its frame loads it: the board's base styles and its button wiring, then the bot's markup. */
export function botBoardFrameHtml(html: string, startingLabel: string): string {
  return `<style>${BOARD_CSS}</style><script>${actionScript(startingLabel)}</script>\n${html}`
}
