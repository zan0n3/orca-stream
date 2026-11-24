import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ webContents: { getAllWebContents: () => [] } }))

import { runPageScript } from './suno-web-driver'

afterEach(() => {
  vi.useRealTimers()
})

describe('runPageScript', () => {
  it('returns what the page script resolves to', async () => {
    const page = { executeJavaScript: vi.fn(async () => ['a', 'b']) }
    await expect(runPageScript(page, 'script', 1000)).resolves.toEqual(['a', 'b'])
    expect(page.executeJavaScript).toHaveBeenCalledWith('script', true)
  })

  it('fails instead of hanging when the page never answers', async () => {
    vi.useFakeTimers()
    const page = { executeJavaScript: vi.fn(() => new Promise<never>(() => {})) }
    const run = runPageScript(page, 'script', 1000)
    const assertion = expect(run).rejects.toThrow('The Suno tab stopped responding')
    await vi.advanceTimersByTimeAsync(1000)
    await assertion
  })
})
