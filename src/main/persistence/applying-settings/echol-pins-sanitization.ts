import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import {
  capEcholPinText,
  ECHOL_PINS_PER_CHANNEL_MAX,
  echolPinSourceKey,
  type EcholPin
} from '../../../shared/echol/echol-pins'

const ID_MAX = 200

function boundedId(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= ID_MAX ? value : null
}

function epochMs(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeEcholPin(pin: unknown, channelId: string): EcholPin | null {
  if (!isPlainRecord(pin)) {
    return null
  }
  const id = boundedId(pin.id)
  const authorName =
    typeof pin.authorName === 'string' ? pin.authorName.trim().slice(0, ID_MAX) : ''
  const text = typeof pin.text === 'string' ? capEcholPinText(pin.text) : ''
  const pinnedAt = epochMs(pin.pinnedAt)
  const sourceAt = epochMs(pin.sourceAt)
  // Why: a pin filed under another channel's key would surface in the wrong channel.
  if (!id || pin.channelId !== channelId || !authorName || !text.trim()) {
    return null
  }
  if (pinnedAt === null || sourceAt === null) {
    return null
  }
  return {
    id,
    channelId,
    threadId: boundedId(pin.threadId),
    authorName,
    botId: boundedId(pin.botId),
    text,
    pinnedAt,
    sourceAt
  }
}

/** Newest first, one pin per id and per source message, at most the channel cap. */
function normalizeChannelPins(raw: unknown, channelId: string): EcholPin[] {
  if (!Array.isArray(raw)) {
    return []
  }
  const pins = raw
    .map((entry) => normalizeEcholPin(entry, channelId))
    .filter((pin): pin is EcholPin => pin !== null)
    .sort((a, b) => b.pinnedAt - a.pinnedAt)
  const ids = new Set<string>()
  const sources = new Set<string>()
  const kept: EcholPin[] = []
  for (const pin of pins) {
    const source = echolPinSourceKey(pin)
    if (ids.has(pin.id) || sources.has(source)) {
      continue
    }
    ids.add(pin.id)
    sources.add(source)
    kept.push(pin)
    if (kept.length === ECHOL_PINS_PER_CHANNEL_MAX) {
      break
    }
  }
  return kept
}

export function normalizeEcholPins(raw: unknown): Record<string, EcholPin[]> {
  if (!isPlainRecord(raw)) {
    return {}
  }
  // Why fromEntries: it defines own properties, so a "__proto__" channel key cannot reach the prototype.
  return Object.fromEntries(
    Object.entries(raw)
      .filter(([channelId]) => boundedId(channelId) !== null)
      .map(([channelId, pins]) => [channelId, normalizeChannelPins(pins, channelId)] as const)
      .filter(([, pins]) => pins.length > 0)
  )
}

/** Echol's pinned messages, sanitized in place on `sanitizedUpdates`. */
export function sanitizeEcholPinsUpdates(
  updates: Partial<GlobalSettings>,
  sanitizedUpdates: Partial<GlobalSettings>
): void {
  if ('echolPins' in updates) {
    sanitizedUpdates.echolPins = normalizeEcholPins(updates.echolPins)
  }
}
