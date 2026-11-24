import { describe, expect, it } from 'vitest'
import {
  rebindDevInspectorWhenFree,
  requestedInspectorEndpoint,
  type InspectorRebindDeps
} from './dev-inspector-rebind'

function fakeDeps(freeAfterOpens: number) {
  let bound = false
  let opens = 0
  const queue: (() => void)[] = []
  const logs: string[] = []
  const deps: InspectorRebindDeps = {
    url: () => (bound ? 'ws://127.0.0.1:9229/x' : undefined),
    open: () => {
      opens += 1
      if (opens >= freeAfterOpens) {
        bound = true
      }
    },
    schedule: (fn) => {
      queue.push(fn)
    },
    log: (m) => logs.push(m)
  }
  const drain = (): void => {
    while (queue.length > 0) {
      queue.shift()?.()
    }
  }
  return { deps, drain, logs, opens: () => opens }
}

describe('requestedInspectorEndpoint', () => {
  it('reads port and host from --inspect and --inspect-brk', () => {
    expect(requestedInspectorEndpoint(['.', '--inspect=9229'])).toEqual({
      host: '127.0.0.1',
      port: 9229
    })
    expect(requestedInspectorEndpoint(['--inspect-brk=0.0.0.0:9333'])).toEqual({
      host: '0.0.0.0',
      port: 9333
    })
  })

  it('ignores launches without an explicit inspector port', () => {
    expect(requestedInspectorEndpoint(['.', '--remote-debugging-port=9461'])).toBeNull()
    expect(requestedInspectorEndpoint(['--inspect'])).toBeNull()
  })
})

describe('rebindDevInspectorWhenFree', () => {
  it('does nothing when the inspector already bound', () => {
    const f = fakeDeps(1)
    f.deps.open(9229, '127.0.0.1')
    rebindDevInspectorWhenFree(true, ['--inspect=9229'], f.deps)
    f.drain()
    expect(f.opens()).toBe(1)
  })

  it('never runs in packaged builds', () => {
    const f = fakeDeps(1)
    rebindDevInspectorWhenFree(false, ['--inspect=9229'], f.deps)
    f.drain()
    expect(f.opens()).toBe(0)
  })

  it('retries until the previous process releases the port', () => {
    const f = fakeDeps(3)
    rebindDevInspectorWhenFree(true, ['--inspect=9229'], f.deps)
    f.drain()
    expect(f.opens()).toBe(3)
    expect(f.logs.at(-1)).toContain('bound on 127.0.0.1:9229')
  })

  it('gives up after the retry budget', () => {
    const f = fakeDeps(Number.POSITIVE_INFINITY)
    rebindDevInspectorWhenFree(true, ['--inspect=9229'], f.deps)
    f.drain()
    expect(f.opens()).toBe(120)
    expect(f.logs.at(-1)).toContain('giving up')
  })
})
