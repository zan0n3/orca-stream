import inspector from 'node:inspector'

// Why: electron-vite restarts the main process with `ps.kill()` and spawns the next one
// immediately, so a slow-quitting predecessor can still hold the `--inspect` port. Node
// then logs "address already in use" once and never retries, leaving tools that drive
// main through the inspector (the Twitch chat engager) dead until a manual restart.
const RETRY_INTERVAL_MS = 1000
const MAX_ATTEMPTS = 120
const INSPECT_FLAG = /^--inspect(?:-brk)?=(?:(\[[^\]]+\]|[^:]+):)?(\d+)$/

export type InspectorEndpoint = { host: string; port: number }

export type InspectorRebindDeps = {
  url: () => string | undefined
  open: (port: number, host: string) => void
  schedule: (fn: () => void, ms: number) => void
  log: (message: string) => void
}

const defaultDeps: InspectorRebindDeps = {
  url: () => inspector.url(),
  open: (port, host) => inspector.open(port, host, false),
  schedule: (fn, ms) => {
    setTimeout(fn, ms).unref()
  },
  log: (message) => console.error(message)
}

export function requestedInspectorEndpoint(argv: readonly string[]): InspectorEndpoint | null {
  for (const arg of argv) {
    const match = INSPECT_FLAG.exec(arg)
    if (match) {
      return { host: match[1] ?? '127.0.0.1', port: Number(match[2]) }
    }
  }
  return null
}

/** Dev only: if `--inspect=<port>` was requested but did not bind, keep retrying until the port frees. */
export function rebindDevInspectorWhenFree(
  isDev: boolean,
  argv: readonly string[],
  deps: InspectorRebindDeps = defaultDeps
): void {
  const endpoint = isDev ? requestedInspectorEndpoint(argv) : null
  if (!endpoint || deps.url()) {
    return
  }
  deps.log(`[orca-dev] Inspector port ${endpoint.port} is busy; retrying until it frees.`)
  let attempts = 0
  const attempt = (): void => {
    attempts += 1
    try {
      deps.open(endpoint.port, endpoint.host)
    } catch {
      // Still busy, or another caller activated it meanwhile; url() below decides.
    }
    if (deps.url()) {
      deps.log(
        `[orca-dev] Inspector bound on ${endpoint.host}:${endpoint.port} after ${attempts} retries.`
      )
      return
    }
    if (attempts >= MAX_ATTEMPTS) {
      deps.log(`[orca-dev] Inspector port ${endpoint.port} never freed; giving up.`)
      return
    }
    deps.schedule(attempt, RETRY_INTERVAL_MS)
  }
  deps.schedule(attempt, RETRY_INTERVAL_MS)
}
