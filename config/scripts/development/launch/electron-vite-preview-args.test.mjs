import { describe, expect, it } from 'vitest'
import { buildElectronViteArgs } from './electron-vite-preview-args.mjs'

describe('buildElectronViteArgs', () => {
  it('keeps dev mode unchanged', () => {
    const env = { ELECTRON_RENDERER_URL: 'http://localhost:5173', V8_INSPECTOR_PORT: '9229' }
    expect(buildElectronViteArgs(['--x'], ['--remote-debugging-port=9461'], env)).toEqual([
      'dev',
      '--x',
      '--remote-debugging-port=9461'
    ])
    expect(env.ELECTRON_RENDERER_URL).toBe('http://localhost:5173')
  })

  it('passes the debug and inspector ports to Electron after -- in preview', () => {
    expect(
      buildElectronViteArgs(['--preview', '--skipBuild'], ['--remote-debugging-port=9461'], {
        V8_INSPECTOR_PORT: '9229'
      })
    ).toEqual(['preview', '--skipBuild', '--', '--remote-debugging-port=9461', '--inspect=9229'])
  })

  it('moves a typed debug port after -- in preview', () => {
    expect(buildElectronViteArgs(['--preview', '--remote-debugging-port=9471'], [], {})).toEqual([
      'preview',
      '--',
      '--remote-debugging-port=9471'
    ])
  })

  it('reuses an existing -- separator', () => {
    expect(
      buildElectronViteArgs(['--preview', '--', '--foo'], ['--remote-debugging-port=9461'], {})
    ).toEqual(['preview', '--', '--foo', '--remote-debugging-port=9461'])
  })

  it('drops a dev-server URL inherited from an Orca terminal', () => {
    const env = {
      ELECTRON_RENDERER_URL: 'http://localhost:5173',
      NODE_ENV_ELECTRON_VITE: 'development'
    }
    expect(buildElectronViteArgs(['--preview'], [], env)).toEqual(['preview'])
    expect(env).toEqual({})
  })
})
