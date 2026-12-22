// CONTRACT (owner: alerts agent). Mounted once by the app shell on every page (shell agent mounts it).
import type React from 'react'
import { useEffect, useRef } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useBots } from '@/lib/bot-catalog'
import { useEcholChannels } from './use-echol-channels'
import { useEcholSelection } from './echol-navigation'
import { nextEcholAlerts, type EcholAlertsSeen } from './echol-alerts-decision'
import {
  deliverEcholAlert,
  isEcholWindowInFront,
  listenForEcholAlertClicks,
  retireEcholAlert
} from './echol-alerts-delivery'

/** Alerts the owner when a bot answers in a channel they aren't reading. Renders nothing. */
export function EcholBackgroundWatcher(): React.JSX.Element | null {
  const { channels, ready } = useEcholChannels()
  const selection = useEcholSelection()
  // Widened to string: the shell adds 'echol' to the views.
  const activeView: string = useAppStoreKey('activeView')
  const bots = useBots()
  const seen = useRef<EcholAlertsSeen | null>(null)
  const viewingChannelId = activeView === 'echol' ? selection.channelId : null

  useEffect(() => listenForEcholAlertClicks(), [])

  useEffect(() => {
    if (viewingChannelId) {
      retireEcholAlert(viewingChannelId)
    }
  }, [viewingChannelId])

  useEffect(() => {
    if (!ready) {
      return
    }
    // A channel on screen in a window the owner isn't looking at still deserves the alert.
    const reading = viewingChannelId && isEcholWindowInFront() ? viewingChannelId : null
    // The first read only records baselines: every channel is new to an empty record.
    const { alerts, seen: next } = nextEcholAlerts(seen.current ?? new Map(), channels, reading)
    seen.current = next
    for (const alert of alerts) {
      const channel = channels.find((candidate) => candidate.id === alert.channelId)
      if (channel) {
        deliverEcholAlert(alert, channel, bots)
      }
    }
  }, [channels, ready, viewingChannelId, bots])

  return null
}
