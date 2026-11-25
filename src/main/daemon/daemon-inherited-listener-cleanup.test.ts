import { describe, expect, it } from 'vitest'
import {
  closeInheritedTcpListeners,
  type ListenerCleanupFs
} from './daemon-inherited-listener-cleanup'

const HEADER =
  '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode'

function row(state: string, inode: string): string {
  return `   0: 0100007F:24F5 00000000:0000 ${state} 00000000:00000000 00:00000000 00000000  1000        0 ${inode} 1 0000000000000000 100 0 0 10 0`
}

function fakeFs(tcp: string[], fds: Record<number, string>) {
  const closed: number[] = []
  const fs: ListenerCleanupFs = {
    readTable: async (path) => {
      if (path === '/proc/net/tcp') {
        return [HEADER, ...tcp].join('\n')
      }
      throw new Error('no tcp6')
    },
    listFds: async () => Object.keys(fds),
    readFdLink: async (fd) => fds[fd] ?? '',
    close: async (fd) => {
      closed.push(fd)
    }
  }
  return { fs, closed }
}

describe('closeInheritedTcpListeners', () => {
  it('closes inherited listen sockets and leaves everything else open', async () => {
    const { fs, closed } = fakeFs([row('0A', '111'), row('01', '222')], {
      0: '/dev/null',
      1: 'socket:[111]',
      7: 'socket:[333]',
      12: 'pipe:[444]',
      73: 'socket:[111]',
      80: 'socket:[222]'
    })
    expect(await closeInheritedTcpListeners('linux', fs)).toEqual([73])
    expect(closed).toEqual([73])
  })

  it('is a no-op off Linux', async () => {
    const { fs, closed } = fakeFs([row('0A', '111')], { 73: 'socket:[111]' })
    expect(await closeInheritedTcpListeners('darwin', fs)).toEqual([])
    expect(closed).toEqual([])
  })
})
