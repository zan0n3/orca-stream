import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StreamPreviewState } from '../../shared/stream-preview'
import type { ObsSession } from './obs-websocket-session'
import { StreamPreview } from './stream-preview'

function fakeObs() {
  let outputBytes = 0
  const requests: string[] = []
  const session: ObsSession = {
    request: async (type) => {
      requests.push(type)
      switch (type) {
        case 'GetCurrentProgramScene':
          return { currentProgramSceneName: 'Main' }
        case 'GetSceneList':
          return { scenes: [{ sceneName: 'Outro' }, { sceneName: 'Main' }] }
        case 'GetStreamStatus':
          outputBytes += 750_000
          return {
            outputActive: true,
            outputBytes,
            outputTimecode: '00:01:00.000',
            outputSkippedFrames: 3,
            outputTotalFrames: 300
          }
        case 'GetRecordStatus':
          return { outputActive: false }
        case 'GetStats':
          return { activeFps: 60, cpuUsage: 4.26, renderSkippedFrames: 0, outputSkippedFrames: 0 }
        case 'GetSourceScreenshot':
          return { imageData: 'data:image/jpeg;base64,AAAA' }
        default:
          return {}
      }
    },
    close: vi.fn()
  }
  return { session, requests }
}

describe('StreamPreview', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('reports scenes top-down, bitrate between polls, and pushes program frames', async () => {
    const obs = fakeObs()
    let now = 0
    const states: StreamPreviewState[] = []
    const frames: string[] = []
    const preview = new StreamPreview({
      openSession: async () => obs.session,
      onState: (state) => states.push(state),
      onFrame: (frame) => frames.push(frame.dataUrl),
      now: () => now
    })

    const first = await preview.watch()
    expect(first).toMatchObject({ connected: true, scene: 'Main', scenes: ['Main', 'Outro'] })
    expect(first.kbps).toBeNull()

    now = 1000
    await vi.advanceTimersByTimeAsync(1000)
    // 750 kB in one second = 6000 kb/s.
    expect(preview.getState().kbps).toBe(6000)
    expect(preview.getState().cpuPercent).toBe(4.3)
    expect(frames.length).toBeGreaterThan(0)
    expect(obs.requests).toContain('GetSourceScreenshot')

    preview.unwatch()
    expect(obs.session.close).toHaveBeenCalled()
    const framesAtStop = frames.length
    await vi.advanceTimersByTimeAsync(2000)
    expect(frames.length).toBe(framesAtStop)
  })
})
