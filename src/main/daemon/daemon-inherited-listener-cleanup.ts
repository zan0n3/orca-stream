import { closeSync, readdirSync, readFileSync, readlinkSync } from 'node:fs'

// Why: Chromium's --remote-debugging-port listen socket is not close-on-exec, so the
// daemon spawned from main inherits it and hands it to every PTY child. After main
// restarts, the port stays bound by shells that never accept, and CDP clients hang.
const TCP_TABLES = ['/proc/net/tcp', '/proc/net/tcp6']
const TCP_LISTEN_STATE = '0A'

export type ListenerCleanupFs = {
  readTable: (path: string) => string
  listFds: () => string[]
  readFdLink: (fd: number) => string
  close: (fd: number) => void
}

const procFs: ListenerCleanupFs = {
  readTable: (path) => readFileSync(path, 'utf8'),
  listFds: () => readdirSync('/proc/self/fd'),
  readFdLink: (fd) => readlinkSync(`/proc/self/fd/${fd}`),
  close: (fd) => closeSync(fd)
}

function listeningSocketInodes(fs: ListenerCleanupFs): Set<string> {
  const inodes = new Set<string>()
  for (const table of TCP_TABLES) {
    let text = ''
    try {
      text = fs.readTable(table)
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
export function closeInheritedTcpListeners(
  platform: NodeJS.Platform = process.platform,
  fs: ListenerCleanupFs = procFs
): number[] {
  if (platform !== 'linux') {
    return []
  }
  const listening = listeningSocketInodes(fs)
  if (listening.size === 0) {
    return []
  }
  const closed: number[] = []
  let fds: string[] = []
  try {
    fds = fs.listFds()
  } catch {
    return []
  }
  for (const name of fds) {
    const fd = Number(name)
    if (!Number.isInteger(fd) || fd <= 2) {
      continue
    }
    try {
      const inode = /^socket:\[(\d+)\]$/.exec(fs.readFdLink(fd))?.[1]
      if (inode && listening.has(inode)) {
        fs.close(fd)
        closed.push(fd)
      }
    } catch {
      // fd closed underneath us (e.g. the readdir handle itself); nothing to do.
    }
  }
  return closed
}
