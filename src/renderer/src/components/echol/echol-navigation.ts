import { useAppStore } from '@/store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { navigateFromRail } from '@/components/app-rail/app-rail-navigation'

export type EcholSelection = { channelId: string | null; threadId: string | null }

/** Shows the Echol page; with a channel (and optional thread) selected. */
export function openEchol(channelId?: string, threadId?: string): void {
  // Settings' discard check runs first, as for every other page switch out of Settings.
  navigateFromRail(() => {
    const state = useAppStore.getState()
    if (state.activeView === 'settings') {
      state.closeSettingsPage()
    }
    useAppStore.getState().openEcholPage(channelId, threadId)
  })
}

export function useEcholSelection(): EcholSelection {
  return useAppStoreKey('echolSelection')
}
