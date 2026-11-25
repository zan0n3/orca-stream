// An Echol alert goes out the way a bot's finished turn does: the notifications dispatch (which applies
// the owner's switches, cooldown, sound and tray), or a toast while the window is in front.
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import {
  deliverAgentAttentionNotification,
  readAgentAttentionNotificationSound
} from '@/attention/agent-attention-notification-delivery'
import { isWorktreeNotificationDeliveryMuted } from '@/attention/worktree-notification-mute'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import type { Bot } from '../../../../shared/bot-types'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import type { EcholAlert } from './echol-alerts-decision'
import { openEchol } from './echol-navigation'

// A desktop click comes back as a focus of this synthetic tab; the prefix keeps it apart from real tabs.
const CLICK_TAB_PREFIX = 'echol-alert-'
// Newest desktop alert per channel, retired once the owner opens that channel.
const shownByChannel = new Map<string, { notificationId: string; tabId: string }>()

export function echolAlertText(alert: Pick<EcholAlert, 'channelName' | 'botName' | 'line'>) {
  return `#${alert.channelName} · ${alert.botName}: ${alert.line}`
}

/** The windowed app is in front of the owner, so a toast reaches them and a banner would be noise. */
export function isEcholWindowInFront(): boolean {
  return document.visibilityState === 'visible' && document.hasFocus()
}

/** The bot's own "Task complete" switch and the room home's mute silence its Echol alerts too. */
function isSilenced(channel: EcholChannelSummary, botName: string, bots: readonly Bot[]): boolean {
  const state = useAppStore.getState()
  if (
    isWorktreeNotificationDeliveryMuted(state, folderWorkspaceKey(channel.group.folderWorkspaceId))
  ) {
    return true
  }
  const bot = bots.find(
    (candidate) => candidate.name === botName && channel.memberBotIds.includes(candidate.id)
  )
  return bot !== undefined && !bot.notifications.taskComplete
}

export function deliverEcholAlert(
  alert: EcholAlert,
  channel: EcholChannelSummary,
  bots: readonly Bot[]
): void {
  if (isSilenced(channel, alert.botName, bots)) {
    return
  }
  const settings = useAppStore.getState().settings
  const text = echolAlertText(alert)
  if (isEcholWindowInFront()) {
    if (!settings?.notifications?.enabled || !settings.notifications.agentTaskComplete) {
      return
    }
    toast(text, {
      id: `echol-alert:${alert.channelId}`,
      action: {
        label: translate('echol.alerts.open', 'Open'),
        onClick: () => openEchol(alert.channelId)
      }
    })
    return
  }
  const tabId = `${CLICK_TAB_PREFIX}${createNonSecureContextUuid()}`
  const notificationId = `echol:${alert.channelId}:${alert.at}`
  retireEcholAlert(alert.channelId)
  shownByChannel.set(alert.channelId, { notificationId, tabId })
  deliverAgentAttentionNotification(
    {
      source: 'agent-task-complete',
      surface: 'agent-session',
      notificationId,
      worktreeId: folderWorkspaceKey(channel.group.folderWorkspaceId),
      paneKey: `${tabId}:${createNonSecureContextUuid()}`,
      worktreeLabel: `#${alert.channelName}`,
      isActiveWorktree: false,
      agentType: alert.botName,
      agentState: 'done',
      agentTurnOutcome: 'success',
      agentLastAssistantMessage: text,
      // Phones hear the room from the host itself; this desktop only speaks for its own screen.
      mobileDeliveredByHost: true
    },
    readAgentAttentionNotificationSound(settings ?? {})
  )
}

/** The owner is reading this channel: its desktop alert has nothing left to say. */
export function retireEcholAlert(channelId: string): void {
  const shown = shownByChannel.get(channelId)
  if (!shown) {
    return
  }
  shownByChannel.delete(channelId)
  void window.api.notifications.dismiss([shown.notificationId]).catch(() => {})
}

/** Routes desktop alert clicks to their channel; main reveals the window before it sends the focus. */
export function listenForEcholAlertClicks(): () => void {
  return window.api.ui.onFocusEditorTab(({ tabId }) => {
    if (!tabId.startsWith(CLICK_TAB_PREFIX)) {
      return
    }
    for (const [channelId, shown] of shownByChannel) {
      if (shown.tabId === tabId) {
        shownByChannel.delete(channelId)
        openEchol(channelId)
        return
      }
    }
  })
}
