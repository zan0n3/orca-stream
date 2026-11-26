import type { EcholOwnerProfile } from '../../../shared/settings/echol-global-settings'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'

export const ECHOL_OWNER_NAME_MAX_LENGTH = 60
export const ECHOL_OWNER_AVATAR_MAX_BYTES = 400 * 1024
// GIF so an animated picture keeps moving; SVG stays out (it can carry script).
const AVATAR_DATA_URL = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** The owner's Echol name and picture; a malformed field is dropped, not the whole profile. */
export function normalizeEcholOwner(value: unknown): EcholOwnerProfile {
  const owner: EcholOwnerProfile = {}
  if (!isPlainObject(value)) {
    return owner
  }
  const name = typeof value.name === 'string' ? value.name.trim() : ''
  if (name) {
    owner.name = name.slice(0, ECHOL_OWNER_NAME_MAX_LENGTH).trimEnd()
  }
  const avatar = value.avatar
  if (
    typeof avatar === 'string' &&
    avatar.length <= ECHOL_OWNER_AVATAR_MAX_BYTES &&
    AVATAR_DATA_URL.test(avatar)
  ) {
    owner.avatar = avatar
  }
  return owner
}

export function sanitizeEcholOwnerSettingsUpdates(
  updates: Partial<GlobalSettings>,
  sanitizedUpdates: Partial<GlobalSettings>
): void {
  if ('echolOwner' in updates) {
    sanitizedUpdates.echolOwner = normalizeEcholOwner(updates.echolOwner)
  }
}
