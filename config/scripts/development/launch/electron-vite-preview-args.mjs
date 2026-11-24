// Why: production bundles (no React dev build, StrictMode double renders, or Vite
// server) with the same dev profile, CLI wrapper, and debug-port setup.
export const PREVIEW_FLAG = '--preview'

/** electron-vite argv for `dev`, or for `preview` when the runner got --preview (runner-only flag). */
export function buildElectronViteArgs(runnerArgs, forwardedExtras, env = process.env) {
  const usePreview = runnerArgs.includes(PREVIEW_FLAG)
  const args = runnerArgs.filter((arg) => arg !== PREVIEW_FLAG)
  if (!usePreview) {
    return ['dev', ...args, ...forwardedExtras]
  }
  // Why: a debug port typed on the command line is an Electron flag too, so it also goes after `--`.
  const isElectronPortFlag = (arg) => /^--(remote-debugging-port|inspect)(=|$)/.test(arg)
  const forwardedRaw = args.filter((arg) => !isElectronPortFlag(arg))
  // Why: launching from an Orca dev terminal inherits its dev-server URL, which would load the dev renderer.
  delete env.ELECTRON_RENDERER_URL
  delete env.NODE_ENV_ELECTRON_VITE
  // Why: electron-vite maps the debug and inspector ports onto Electron only in dev (the chat
  // engager drives main through --inspect), so preview passes them after `--`.
  const electronArgs = [
    ...args.filter(isElectronPortFlag),
    ...forwardedExtras,
    ...(env.V8_INSPECTOR_PORT ? [`--inspect=${env.V8_INSPECTOR_PORT}`] : [])
  ]
  if (electronArgs.length === 0) {
    return ['preview', ...forwardedRaw]
  }
  const separator = forwardedRaw.includes('--') ? [] : ['--']
  return ['preview', ...forwardedRaw, ...separator, ...electronArgs]
}
