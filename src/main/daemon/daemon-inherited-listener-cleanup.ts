import { close } from 'node:fs'
import { readdir, readFile, readlink } from 'node:fs/promises'
import { promisify } from 'node:util'

// Why: Chromium's --remote-debugging-port listen socket is not close-on-exec, so the
// daemon spawned from main inherits it and hands it to every PTY child. After main
// restarts, the port stays bound by shells that never accept, and CDP clients hang.
const TCP_TABLES = ['/proc/net/tcp', '/proc/net/tcp6']
const TCP_LISTEN_STATE = '0A'

export type ListenerCleanupFs = {
  readTable: (path: string) => Promise<string>
  listFds: () => Promise<string[]>
  readFdLink: (fd: number) => Promise<string>
  close: (fd: number) => Promise<void>
}

const closeFd = promisify(close)
const procFs: ListenerCleanupFs = {
  readTable: (path) => readFile(path, 'utf8'),
  listFds: () => readdir('/proc/self/fd'),
  readFdLink: (fd) => readlink(`/proc/self/fd/${fd}`),
  close: (fd) => closeFd(fd)
}

async function listeningSocketInodes(fs: ListenerCleanupFs): Promise<Set<string>> {
  const inodes = new Set<string>()
  for (const table of TCP_TABLES) {
    let text = ''
    try {
      text = await fs.readTable(table)
    } catch {
      continue
    }
    for (const line of text.split('\n').slice(1)) {
      const cols = line.trim().split(/\s+/)
      // Columns: sl local rem st tx:rx tr:when retrnsmt uid timeout inode
      if (cols[3] === TCP_LISTEN_STATE && cols[9]) {
        inodes.add(cols[9])
      }
    }
  }
  return inodes
}

/** Linux only: close TCP listen sockets inherited from the spawner. Returns the closed fds. */
export async function closeInheritedTcpListeners(
  platform: NodeJS.Platform = process.platform,
  fs: ListenerCleanupFs = procFs
): Promise<number[]> {
  if (platform !== 'linux') {
    return []
  }
  const listening = await listeningSocketInodes(fs)
  if (listening.size === 0) {
    return []
  }
  const closed: number[] = []
  let fds: string[] = []
  try {
    fds = await fs.listFds()
  } catch {
    return []
  }
  for (const name of fds) {
    const fd = Number(name)
    if (!Number.isInteger(fd) || fd <= 2) {
      continue
    }
    try {
      const inode = /^socket:\[(\d+)\]$/.exec(await fs.readFdLink(fd))?.[1]
      if (inode && listening.has(inode)) {
        await fs.close(fd)
        closed.push(fd)
      }
    } catch {
      // fd closed underneath us (e.g. the readdir handle itself); nothing to do.
    }
  }
  return closed
}
