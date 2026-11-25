import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'

/** The newest post `at` each channel has been accounted for: alerted, seen, or the startup baseline. */
export type EcholAlertsSeen = ReadonlyMap<string, number | null>

export type EcholAlert = {
  channelId: string
  channelName: string
  botName: string
  line: string
  at: number
}

/** Longest answer line an alert quotes. */
export const ECHOL_ALERT_LINE_MAX = 140

/** The answer's first non-empty line, cut to fit one notification line. */
export function echolAlertLine(text: string): string {
  const first =
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ''
  const line = first.replace(/\s+/g, ' ')
  return line.length <= ECHOL_ALERT_LINE_MAX
    ? line
    : `${line.slice(0, ECHOL_ALERT_LINE_MAX - 1).trimEnd()}…`
}

/** Which channels earn an alert since `seen`, and the record to keep. A channel seen for the first
 *  time only sets its baseline, so startup and newly listed channels never burst. */
export function nextEcholAlerts(
  seen: EcholAlertsSeen,
  channels: readonly Pick<EcholChannelSummary, 'id' | 'name' | 'latest' | 'muted'>[],
  viewingChannelId: string | null
): { alerts: EcholAlert[]; seen: Map<string, number | null> } {
  const next = new Map<string, number | null>()
  const alerts: EcholAlert[] = []
  for (const channel of channels) {
    const latest = channel.latest
    const at = latest?.at ?? null
    const known = seen.has(channel.id)
    const previous = seen.get(channel.id) ?? null
    // Never move backwards: an older listing arriving late must not re-arm an alert.
    next.set(channel.id, previous !== null && (at === null || at < previous) ? previous : at)
    if (
      !known ||
      !latest ||
      (previous !== null && latest.at <= previous) ||
      latest.authorName === null ||
      channel.muted ||
      channel.id === viewingChannelId
    ) {
      continue
    }
    alerts.push({
      channelId: channel.id,
      channelName: channel.name,
      botName: latest.authorName,
      line: echolAlertLine(latest.text),
      at: latest.at
    })
  }
  return { alerts, seen: next }
}
