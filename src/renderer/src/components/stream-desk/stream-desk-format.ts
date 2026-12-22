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

export function formatCount(value: number | null | undefined, intlLocale: string): string {
  return value === null || value === undefined ? '–' : value.toLocaleString(intlLocale)
}

const DURATION_UNITS = [
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3600 },
  { unit: 'minute', seconds: 60 }
] as const

const durationFormatters = new Map<string, Intl.NumberFormat>()

/** Largest whole unit, narrow ("10m", "1h", "7d" in English), like the chat notices. */
export function formatShortDuration(seconds: number, intlLocale: string): string {
  const match = DURATION_UNITS.find((entry) => seconds % entry.seconds === 0)
  const unit = match?.unit ?? 'second'
  const amount = match ? seconds / match.seconds : seconds
  const key = `${intlLocale}:${unit}`
  let formatter = durationFormatters.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(intlLocale, { style: 'unit', unit, unitDisplay: 'narrow' })
    durationFormatters.set(key, formatter)
  }
  return formatter.format(amount)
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
