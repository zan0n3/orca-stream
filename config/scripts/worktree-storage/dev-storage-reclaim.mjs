import { resolve } from 'node:path'
import { spawnProcess } from '@orca/process-host'

export function startDevStorageReclaim({
  repoRoot,
  env = process.env,
  spawn = spawnProcess,
  report = console.error
}) {
  // orca-stream: opt-in only. It judges age by the folder's own mtime, so it deleted node_modules/out
  // from worktrees in daily use (including the running stream app) on 2026-11-24.
  if (env.ORCA_DEV_STORAGE_RECLAIM !== '1') {
    return
  }
  try {
    // The worker owns its lock after dev exits and must not keep captured dev output open.
    const child = spawn({
      program: process.execPath,
      args: [
        resolve(import.meta.dirname, 'reclaim-worktree-space.mjs'),
        '--repo',
        repoRoot,
        '--exclude-worktree',
        repoRoot,
        '--automatic',
        '--apply'
      ],
      cwd: repoRoot,
      env,
      detached: true,
      stdio: 'ignore'
    })
    child.on('error', (error) => report(`[orca-dev] Storage cleanup skipped: ${error.message}`))
    child.on('exit', (code) => {
      if (code !== 0) {
        report('[orca-dev] Storage cleanup did not finish; retry with pnpm reclaim-space.')
      }
    })
    child.unref()
  } catch (error) {
    report(`[orca-dev] Storage cleanup skipped: ${error.message}`)
  }
}
