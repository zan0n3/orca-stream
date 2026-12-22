// Echol's chords: the quick switcher from anywhere, and channel cycling while the Echol page is shown.
import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { textFieldClaimsActionKey } from '@/lib/keyboard/text-field-shortcut-policy'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { getKeybindingContext } from '@/lib/app-commands/app-command-handlers'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { keybindingMatchesAction } from '../../../../shared/keybindings/matching'
import type { KeybindingActionId } from '../../../../shared/keybindings/types'
import { openEchol, useEcholSelection } from './echol-navigation'
import { useEcholChannels } from './use-echol-channels'
import { adjacentEcholChannelId, nextUnreadEcholChannelId } from './echol-switcher-channel-cycle'
import {
  ECHOL_QUICK_SWITCHER_ATTRIBUTE,
  setEcholQuickSwitcherOpen,
  useEcholQuickSwitcherOpen
} from './echol-switcher-open-state'

const ECHOL_VIEW = 'echol'
const CYCLE_ACTION_IDS: readonly KeybindingActionId[] = [
  'echol.nextUnreadChannel',
  'echol.nextChannel',
  'echol.previousChannel'
]

function matchesAction(actionId: KeybindingActionId, event: KeyboardEvent): boolean {
  const state = useAppStore.getState()
  return keybindingMatchesAction(actionId, event, getShortcutPlatform(), state.keybindings, {
    context: getKeybindingContext(event.target),
    terminalShortcutPolicy: state.settings?.terminalShortcutPolicy
  })
}

function ignoredKey(event: KeyboardEvent): boolean {
  const target = event.target
  return (
    event.defaultPrevented ||
    isImeOwnedKeyboardEvent(event) ||
    // The Settings recorder captures chords without running them.
    (target instanceof Element && target.closest('[data-shortcut-recorder-active]') !== null)
  )
}

function insideSwitcher(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(`[${ECHOL_QUICK_SWITCHER_ATTRIBUTE}]`) !== null
}

function claim(event: KeyboardEvent, run: () => void): void {
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) {
    run()
  }
}

export function useEcholSwitcherChords(): void {
  const { channels } = useEcholChannels()
  const selection = useEcholSelection()
  const switcherOpen = useEcholQuickSwitcherOpen()
  // Widened to string: the shell agent adds 'echol' to the view union.
  const activeView: string = useAppStoreKey('activeView')
  const cyclingActive = activeView === ECHOL_VIEW && !switcherOpen

  const cycle = useLatestHandler((actionId: KeybindingActionId): void => {
    const current = selection.channelId
    const next =
      actionId === 'echol.nextUnreadChannel'
        ? nextUnreadEcholChannelId(channels, current)
        : adjacentEcholChannelId(
            channels.map((channel) => channel.id),
            current,
            actionId === 'echol.nextChannel' ? 1 : -1
          )
    if (next && next !== current) {
      openEchol(next)
    }
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (ignoredKey(event) || !matchesAction('echol.quickSwitcher', event)) {
        return
      }
      const fromSwitcher = insideSwitcher(event.target)
      if (!fromSwitcher && textFieldClaimsActionKey(event, 'echol.quickSwitcher')) {
        return
      }
      claim(event, () => setEcholQuickSwitcherOpen(!fromSwitcher))
    }
    addAppKeyListener('keydown', onKeyDown)
    return () => removeAppKeyListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!cyclingActive) {
      return
    }
    // Bubble phase, not the app router: the composer's own Alt+Down (a pill's chat list) claims first.
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target
      if (
        ignoredKey(event) ||
        (target instanceof Element &&
          target.closest('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null)
      ) {
        return
      }
      const actionId = CYCLE_ACTION_IDS.find(
        (id) => matchesAction(id, event) && !textFieldClaimsActionKey(event, id)
      )
      if (actionId) {
        claim(event, () => cycle(actionId))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cyclingActive, cycle])
}
