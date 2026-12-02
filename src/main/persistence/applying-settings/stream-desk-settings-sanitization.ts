import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import { sanitizeStreamSettingsUpdates } from './stream-settings-sanitization'
import { sanitizeEcholSettingsUpdates } from './echol-data-settings-sanitization'
import { sanitizeEcholPinsUpdates } from './echol-pins-sanitization'
import { sanitizeEcholOwnerSettingsUpdates } from './echol-owner-settings-sanitization'

/** The fork's stream and Echol settings, sanitized in place on `sanitizedUpdates`. */
export function sanitizeStreamDeskSettingsUpdates(
  updates: Partial<GlobalSettings>,
  sanitizedUpdates: Partial<GlobalSettings>
): void {
  sanitizeStreamSettingsUpdates(updates, sanitizedUpdates)
  sanitizeEcholSettingsUpdates(updates, sanitizedUpdates)
  sanitizeEcholPinsUpdates(updates, sanitizedUpdates)
  sanitizeEcholOwnerSettingsUpdates(updates, sanitizedUpdates)
}
