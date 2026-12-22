// A bot's board as its chat shows it: the page read like a chat visual, with the pictures beside it inlined.
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open } from 'node:fs/promises'
import { join } from 'node:path'
import {
  BOT_BOARD_FILE,
  BOT_BOARD_IMAGE_MAX_BYTES,
  BOT_BOARD_IMAGES_MAX_BYTES,
  botBoardImageNames,
  botBoardImageType,
  withBotBoardImages,
  type BotBoardDocument
} from '../../../shared/bots/bot-board'
import { readNativeChatVisualFile } from '../../native-chat/conversation-files/native-chat-visual-file-read'

/** A regular file directly in `folder`, never a link, within `maxBytes`; null otherwise. */
export async function readBotHomeSibling(
  folder: string,
  name: string,
  maxBytes: number
): Promise<Buffer | null> {
  const path = join(folder, name)
  // Windows has no O_NOFOLLOW, so lstat refuses a link there; the opened file's own stats decide the rest.
  if (!(await lstat(path).catch(() => null))?.isFile()) {
    return null
  }
  const handle = await open(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)
  ).catch(() => null)
  if (!handle) {
    return null
  }
  const bytes = await handle
    .stat()
    .then((stats) => (stats.isFile() && stats.size <= maxBytes ? handle.readFile() : null))
    .catch(() => null)
  await handle.close().catch(() => {})
  return bytes && bytes.length <= maxBytes ? bytes : null
}

export async function botBoardFileExists(folder: string): Promise<boolean> {
  try {
    return (await lstat(join(folder, BOT_BOARD_FILE))).isFile()
  } catch {
    return false
  }
}

const BOARD_STAT_CACHE_MAX = 128

type CachedBoardStat = {
  pageKey: string
  imageNames: string[]
  imageSignatures: string[]
  revision: string
}

// Why: 2s board polls should skip full 512 KiB reads, UTF-8 decoding, and SHA-256 when mtime/size/ino match.
const boardStatCache = new Map<string, CachedBoardStat>()

function fileStatKey(stats: { dev: number; ino: number; size: number; mtimeMs: number }): string {
  return `${stats.dev}:${stats.ino}:${stats.size}:${stats.mtimeMs}`
}

async function cachedBoardUnchanged(folder: string, knownRevision: string): Promise<boolean> {
  const cached = boardStatCache.get(folder)
  if (!cached || cached.revision !== knownRevision) {
    return false
  }
  const pageStats = await lstat(join(folder, BOT_BOARD_FILE)).catch(() => null)
  if (!pageStats?.isFile() || fileStatKey(pageStats) !== cached.pageKey) {
    boardStatCache.delete(folder)
    return false
  }
  for (let i = 0; i < cached.imageNames.length; i++) {
    const stats = await lstat(join(folder, cached.imageNames[i])).catch(() => null)
    const sig = stats?.isFile() ? `${stats.size}:${stats.mtimeMs}` : 'missing'
    if (sig !== cached.imageSignatures[i]) {
      boardStatCache.delete(folder)
      return false
    }
  }
  return true
}

/** The board now; null when the bot has written none (or one Orca can't show). `unchanged` when
 *  the page and its pictures are the revision the client holds. */
export async function readBotBoardFile(
  folder: string,
  knownRevision?: string
): Promise<BotBoardDocument | { unchanged: true; revision: string } | null> {
  if (knownRevision && (await cachedBoardUnchanged(folder, knownRevision))) {
    return { unchanged: true, revision: knownRevision }
  }
  const pageStats = await lstat(join(folder, BOT_BOARD_FILE)).catch(() => null)
  if (!pageStats?.isFile()) {
    boardStatCache.delete(folder)
    return null
  }
  const page = await readNativeChatVisualFile(folder, BOT_BOARD_FILE).catch(() => null)
  if (!page?.ok || !('html' in page)) {
    boardStatCache.delete(folder)
    return null
  }
  let updatedAt = pageStats.mtimeMs
  // Sized and dated first, so an unchanged poll reads no picture.
  const hash = createHash('sha256').update(page.revision)
  const allImageNames = botBoardImageNames(page.html)
  const imageSignatures: string[] = []
  const images: string[] = []
  let total = 0
  for (const name of allImageNames) {
    const stats = await lstat(join(folder, name)).catch(() => null)
    imageSignatures.push(stats?.isFile() ? `${stats.size}:${stats.mtimeMs}` : 'missing')
    if (
      !stats?.isFile() ||
      stats.size > BOT_BOARD_IMAGE_MAX_BYTES ||
      total + stats.size > BOT_BOARD_IMAGES_MAX_BYTES
    ) {
      continue
    }
    total += stats.size
    updatedAt = Math.max(updatedAt, stats.mtimeMs)
    images.push(name)
    hash.update(`\n${name}:${stats.size}:${stats.mtimeMs}`)
  }
  const revision = hash.digest('hex').slice(0, 32)
  if (boardStatCache.size >= BOARD_STAT_CACHE_MAX) {
    boardStatCache.clear()
  }
  boardStatCache.set(folder, {
    pageKey: fileStatKey(pageStats),
    imageNames: allImageNames,
    imageSignatures,
    revision
  })
  if (revision === knownRevision) {
    return { unchanged: true, revision }
  }
  const urls = new Map<string, string>()
  for (const name of images) {
    const bytes = await readBotHomeSibling(folder, name, BOT_BOARD_IMAGE_MAX_BYTES)
    if (bytes) {
      urls.set(name, `data:${botBoardImageType(name)};base64,${bytes.toString('base64')}`)
    }
  }
  return {
    revision,
    html: withBotBoardImages(page.html, urls),
    ...(updatedAt > 0 ? { updatedAt: Math.round(updatedAt) } : {})
  }
}
