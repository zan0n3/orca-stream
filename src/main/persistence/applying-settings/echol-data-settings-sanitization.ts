import type { EcholChannelMeta } from '../../../shared/echol/echol-types'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'

export const ECHOL_CHANNELS_MAX = 500
export const ECHOL_TOPIC_MAX_LENGTH = 250
const ECHOL_CHANNEL_ID_MAX_LENGTH = 200

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function normalizeChannelMeta(value: unknown): EcholChannelMeta | null {
  if (!isPlainObject(value)) {
    return null
  }
  const meta: EcholChannelMeta = {}
  const topic = typeof value.topic === 'string' ? value.topic.trim() : ''
  if (topic) {
    meta.topic = topic.slice(0, ECHOL_TOPIC_MAX_LENGTH)
  }
  if (typeof value.starred === 'boolean') {
    meta.starred = value.starred
  }
  if (typeof value.muted === 'boolean') {
    meta.muted = value.muted
  }
  if (
    typeof value.lastReadAt === 'number' &&
    Number.isFinite(value.lastReadAt) &&
    value.lastReadAt >= 0
  ) {
    meta.lastReadAt = value.lastReadAt
  }
  return meta
}

/** Echol's per-channel metadata, keyed by bot group id; anything malformed is dropped. */
export function normalizeEcholChannels(value: unknown): Record<string, EcholChannelMeta> {
  const channels: Record<string, EcholChannelMeta> = {}
  if (!isPlainObject(value)) {
    return channels
  }
  let count = 0
  for (const [id, entry] of Object.entries(value)) {
    if (count >= ECHOL_CHANNELS_MAX) {
      break
    }
    if (!id.trim() || id.length > ECHOL_CHANNEL_ID_MAX_LENGTH || id === '__proto__') {
      continue
    }
    const meta = normalizeChannelMeta(entry)
    if (meta) {
      channels[id] = meta
      count += 1
    }
  }
  return channels
}

export function sanitizeEcholSettingsUpdates(
  updates: Partial<GlobalSettings>,
  sanitizedUpdates: Partial<GlobalSettings>
): void {
  if ('echolChannels' in updates) {
    sanitizedUpdates.echolChannels = normalizeEcholChannels(updates.echolChannels)
  }
}
