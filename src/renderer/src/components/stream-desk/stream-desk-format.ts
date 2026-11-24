/** "1h 05m" past an hour, otherwise "4m 09s"; matches the old chat page's uptime format. */
export function formatElapsed(since: number, now: number): string {
  const total = Math.max(0, Math.floor((now - since) / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return hours > 0
    ? `${hours}h ${String(minutes).padStart(2, '0')}m`
    : `${minutes}m ${String(seconds).padStart(2, '0')}s`
}

export function formatCount(value: number | null | undefined): string {
  return value === null || value === undefined ? '–' : value.toLocaleString()
}

/** OBS timecodes are HH:MM:SS.mmm; the desk shows whole seconds. */
export function formatTimecode(timecode: string | null): string {
  return timecode ? timecode.replace(/\.\d+$/, '') : '–'
}

export function formatBitrate(kbps: number | null): string {
  if (kbps === null) {
    return '–'
  }
  return kbps >= 1000 ? `${(kbps / 1000).toFixed(1)} Mb/s` : `${kbps} kb/s`
}

export function formatPercent(part: number, total: number): string {
  return total > 0 ? `${((part / total) * 100).toFixed(1)}%` : '0%'
}
