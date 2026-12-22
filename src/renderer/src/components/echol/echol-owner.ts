// The owner's name and picture on their Echol messages, from settings (`echolOwner`).
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import type { EcholOwnerProfile } from '../../../../shared/settings/echol-global-settings'

export type EcholOwner = { name: string; avatarUrl: string | null }

export function useEcholOwner(): EcholOwner {
  const t = useTranslate()
  const name = useAppStoreKey('settings', (settings) => settings?.echolOwner?.name)
  const avatar = useAppStoreKey('settings', (settings) => settings?.echolOwner?.avatar)
  return { name: name?.trim() || t('echol.owner.defaultName', 'You'), avatarUrl: avatar ?? null }
}

export function useEcholOwnerProfile(): EcholOwnerProfile | undefined {
  return useAppStoreKey('settings', (settings) => settings?.echolOwner)
}

/** Saves the whole profile; main trims the name and drops a picture it will not keep. */
export function saveEcholOwnerProfile(profile: EcholOwnerProfile): Promise<void> {
  const name = profile.name?.trim()
  return useAppStore.getState().updateSettingsOrThrow({
    echolOwner: { ...(name ? { name } : {}), ...(profile.avatar ? { avatar: profile.avatar } : {}) }
  })
}
