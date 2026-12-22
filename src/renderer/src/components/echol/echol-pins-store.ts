// Echol's pinned messages, stored in settings (`echolPins`) per channel, newest first.
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import {
  capEcholPinText,
  ECHOL_PINS_PER_CHANNEL_MAX,
  echolPinSourceKey,
  type EcholPin
} from '../../../../shared/echol/echol-pins'

export type EcholPinSource = Pick<EcholPin, 'authorName' | 'sourceAt'>
export type EcholPinInput = Omit<EcholPin, 'id' | 'pinnedAt'>
type EcholPinsByChannel = Record<string, EcholPin[]>

const NO_PINS: readonly EcholPin[] = []

/** The channel's pins, newest first. */
export function useEcholPins(channelId: string | null): readonly EcholPin[] {
  return useAppStoreKey('settings', (settings) =>
    channelId ? (settings?.echolPins?.[channelId] ?? NO_PINS) : NO_PINS
  )
}

export function findEcholPin(
  pins: readonly EcholPin[],
  source: EcholPinSource
): EcholPin | undefined {
  const key = echolPinSourceKey(source)
  return pins.find((pin) => echolPinSourceKey(pin) === key)
}

/** The pin holding this message, if any. */
export function useEcholPinFor(channelId: string, source: EcholPinSource): EcholPin | undefined {
  const pins = useEcholPins(channelId)
  return findEcholPin(pins, source)
}

export function isEcholMessagePinned(channelId: string, source: EcholPinSource): boolean {
  const pins = useAppStore.getState().settings?.echolPins?.[channelId] ?? NO_PINS
  return findEcholPin(pins, source) !== undefined
}

// Why a chain: echolPins is written whole, so overlapping writes would each drop the other's change.
let writes: Promise<void> = Promise.resolve()

function writeEcholPins(
  change: (all: EcholPinsByChannel) => EcholPinsByChannel | null
): Promise<void> {
  const run = writes
    .catch(() => undefined)
    .then(async () => {
      const state = useAppStore.getState()
      // Before settings load the stored pins are unknown; writing then would erase them.
      if (!state.settings) {
        return
      }
      const next = change(state.settings.echolPins ?? {})
      if (next) {
        await state.updateSettings({ echolPins: next })
      }
    })
  writes = run
  return run
}

/** Pins the message, unless that message is already pinned in its channel. */
export function pinEcholMessage(input: EcholPinInput): Promise<void> {
  return writeEcholPins((all) => {
    const current = all[input.channelId] ?? []
    if (findEcholPin(current, input)) {
      return null
    }
    const pin: EcholPin = {
      ...input,
      text: capEcholPinText(input.text),
      id: createNonSecureContextUuid(),
      pinnedAt: Date.now()
    }
    return {
      ...all,
      [input.channelId]: [pin, ...current].slice(0, ECHOL_PINS_PER_CHANNEL_MAX)
    }
  })
}

export function unpinEcholMessage(channelId: string, pinId: string): Promise<void> {
  return writeEcholPins((all) => {
    const current = all[channelId] ?? []
    const kept = current.filter((pin) => pin.id !== pinId)
    if (kept.length === current.length) {
      return null
    }
    const others = Object.fromEntries(Object.entries(all).filter(([id]) => id !== channelId))
    return kept.length > 0 ? { ...others, [channelId]: kept } : others
  })
}
