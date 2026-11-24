import { describe, expect, it } from 'vitest'
import { buildElectronViteArgs } from './electron-vite-preview-args.mjs'

describe('buildElectronViteArgs', () => {
  it('keeps dev mode unchanged', () => {
    const env = { ELECTRON_RENDERER_URL: 'http://localhost:5173', V8_INSPECTOR_PORT: '9229' }
    const args = buildElectronViteArgs({
      usePreview: false,
      forwardedRaw: ['--x'],
      forwardedExtras: ['--remote-debugging-port=9461'],
      env
    })
    expect(args).toEqual(['dev', '--x', '--remote-debugging-port=9461'])
    expect(env.ELECTRON_RENDERER_URL).toBe('http://localhost:5173')
  })

  it('passes the debug and inspector ports to Electron after -- in preview', () => {
    const args = buildElectronViteArgs({
      usePreview: true,
      forwardedRaw: ['--skipBuild'],
      forwardedExtras: ['--remote-debugging-port=9461'],
      env: { V8_INSPECTOR_PORT: '9229' }
    })
    expect(args).toEqual([
      'preview',
      '--skipBuild',
      '--',
      '--remote-debugging-port=9461',
      '--inspect=9229'
    ])
  })

  it('reuses an existing -- separator', () => {
    const args = buildElectronViteArgs({
      usePreview: true,
      forwardedRaw: ['--', '--foo'],
      forwardedExtras: ['--remote-debugging-port=9461'],
      env: {}
    })
    expect(args).toEqual(['preview', '--', '--foo', '--remote-debugging-port=9461'])
  })

  it('drops a dev-server URL inherited from an Orca terminal', () => {
    const env = {
      ELECTRON_RENDERER_URL: 'http://localhost:5173',
      NODE_ENV_ELECTRON_VITE: 'development'
    }
    expect(
      buildElectronViteArgs({ usePreview: true, forwardedRaw: [], forwardedExtras: [], env })
    ).toEqual(['preview'])
    expect(env).toEqual({})
  })
})
