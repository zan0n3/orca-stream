// A channel being created or edited: its name, topic, bots and who answers, and the bot-group calls
// that save it. The roster rules are the members dialog's (BotGroupMembersDialog).
import { useMemo, useState } from 'react'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { useBots } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { refreshBotGroups, useBotGroups } from '@/lib/bot-group-list'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup, BotGroupReplyMode } from '../../../../shared/bots/bot-group'
import { botGroupPickOrder } from '../../../../shared/bots/bot-group-pick'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import {
  groupMemberKeys,
  mixable,
  remoteRoster,
  withUnlistedMembers
} from '../bots/bot-group-members-dialog-roster'
import {
  echolChannelNameProblem,
  finalEcholChannelName,
  typedEcholChannelName,
  type EcholChannelNameProblem
} from './echol-data-channel-name'
import { updateEcholChannelMeta } from './use-echol-channels'

export type EcholReplyChoice = 'all' | 'mentions' | 'bot'

export type EcholChannelDraftProblem =
  | EcholChannelNameProblem
  | 'pickBot'
  | 'needsLocal'
  | 'pickReplier'

type ReplyMode = BotGroupReplyMode

function replyChoiceOf(group: BotGroup | undefined): EcholReplyChoice {
  return group ? group.replyMode.kind : 'bot'
}

export function useEcholChannelDraft(
  group?: BotGroup,
  savedTopic?: string | null,
  initialName?: string
) {
  const listedBots = useBots()
  const groups = useBotGroups()
  // As the members dialog: a room here may hold paired computers' bots; one elsewhere only its own.
  const canMix = !isPairedWebClientWindow() && (!group || group.hostId === LOCAL_EXECUTION_HOST_ID)
  const bots = useMemo(
    () => (canMix ? withUnlistedMembers(listedBots, group) : [...listedBots]),
    [canMix, listedBots, group]
  )
  const manyHosts = useMemo(
    () => !isPairedWebClientWindow() && new Set(bots.map((bot) => bot.hostId)).size > 1,
    [bots]
  )
  const savedKeys = useMemo(() => (group ? groupMemberKeys(group) : []), [group])
  const [name, setNameText] = useState(group?.name ?? typedEcholChannelName(initialName ?? ''))
  const [topic, setTopic] = useState(savedTopic ?? '')
  const [selected, setSelected] = useState<string[]>(savedKeys)
  const [reply, setReply] = useState<EcholReplyChoice>(replyChoiceOf(group))
  const [replierKey, setReplierKey] = useState<string | null>(
    group?.replyMode.kind === 'bot'
      ? botRefKey({ hostId: group.hostId, id: group.replyMode.botId })
      : null
  )

  const order = botGroupPickOrder(savedKeys, selected)
  const picked = order.flatMap((key) => bots.find((bot) => botRefKey(bot) === key) ?? [])
  const pickHosts = new Set(picked.map((bot) => bot.hostId))
  const spans = pickHosts.size > 1 || (group?.remoteMembers?.length ?? 0) > 0
  const hostId: ExecutionHostId | null =
    group?.hostId ?? (pickHosts.size > 1 ? LOCAL_EXECUTION_HOST_ID : (picked[0]?.hostId ?? null))
  const hostedHere = group ? group.hostId === LOCAL_EXECUTION_HOST_ID : pickHosts.size > 1
  const needsLocal =
    canMix && hostedHere && order.length > 0 && !pickHosts.has(LOCAL_EXECUTION_HOST_ID)
  // Only the host's own members can be the one that answers; a paired computer's answers when asked.
  const repliers = picked.filter((bot) => bot.hostId === hostId)
  const replier =
    repliers.find((bot) => botRefKey(bot) === replierKey) ?? (group ? undefined : repliers[0])
  // Editing keeps a typed name as it was until it changes, so an older free-form name still saves.
  const nameProblem =
    group && name === group.name ? null : echolChannelNameProblem(name, groups, group?.id)
  const problem: EcholChannelDraftProblem | null =
    nameProblem ??
    (order.length === 0
      ? 'pickBot'
      : needsLocal
        ? 'needsLocal'
        : reply === 'bot' && !replier
          ? 'pickReplier'
          : null)
  const pickHost = group?.hostId ?? picked[0]?.hostId ?? null
  const unavailable = (bot: Bot): boolean =>
    canMix ? !mixable(bot.hostId) : pickHost !== null && bot.hostId !== pickHost

  const replyMode: ReplyMode =
    reply === 'bot' && replier
      ? { kind: 'bot', botId: replier.id }
      : { kind: reply === 'all' ? 'all' : 'mentions' }
  const savedName = group && name === group.name ? group.name : finalEcholChannelName(name)
  const membersChanged =
    !group ||
    order.length !== savedKeys.length ||
    order.some((key, index) => savedKeys[index] !== key)

  return {
    bots,
    manyHosts,
    name,
    setName: (value: string) => setNameText(typedEcholChannelName(value)),
    topic,
    setTopic,
    selected,
    toggle: (bot: Bot) => {
      const key = botRefKey(bot)
      setSelected((keys) => (keys.includes(key) ? keys.filter((x) => x !== key) : [...keys, key]))
    },
    reply,
    setReply: (choice: EcholReplyChoice) => {
      setReply(choice)
      if (choice === 'bot' && !replier && repliers[0]) {
        setReplierKey(botRefKey(repliers[0]))
      }
    },
    repliers,
    replier: replier ?? null,
    setReplier: (bot: Bot) => setReplierKey(botRefKey(bot)),
    canMix,
    unavailable,
    problem,
    /** The calls that save this draft; null when there is nothing to save. */
    plan: (): EcholChannelSavePlan | null => {
      if (problem || !hostId) {
        return null
      }
      const host = { hostId }
      // The answering bot first: a new group starts with its first bot answering.
      const local = picked
        .filter((bot) => bot.hostId === hostId)
        .sort((a, b) => Number(b === replier) - Number(a === replier))
      const remoteBots =
        canMix && hostId === LOCAL_EXECUTION_HOST_ID && spans
          ? remoteRoster(order, bots, group)
          : undefined
      const roster = {
        botIds: local.map((bot) => bot.id),
        ...(remoteBots ? { remoteBots } : {})
      }
      const topicText = topic.trim()
      const topicChanged = topicText !== (savedTopic ?? '').trim()
      if (!group) {
        return {
          kind: 'create',
          host,
          params: { name: savedName, ...roster },
          replyMode: replyMode.kind === 'bot' ? null : replyMode,
          topic: topicText
        }
      }
      const sameReply =
        replyMode.kind === group.replyMode.kind &&
        (replyMode.kind !== 'bot' ||
          (group.replyMode.kind === 'bot' && group.replyMode.botId === replyMode.botId))
      const update = {
        ...(savedName !== group.name ? { name: savedName } : {}),
        ...(membersChanged ? roster : {}),
        ...(sameReply ? {} : { replyMode })
      }
      if (Object.keys(update).length === 0 && !topicChanged) {
        return null
      }
      return {
        kind: 'update',
        group,
        params: Object.keys(update).length > 0 ? update : null,
        topic: topicChanged ? topicText : null
      }
    }
  }
}

export type EcholChannelDraft = ReturnType<typeof useEcholChannelDraft>

type Roster = { botIds: string[]; remoteBots?: ReturnType<typeof remoteRoster> }

export type EcholChannelSavePlan =
  | {
      kind: 'create'
      host: { hostId: ExecutionHostId }
      params: Roster & { name: string }
      /** Sent after create when it isn't the default (the first bot answers). */
      replyMode: ReplyMode | null
      topic: string
    }
  | {
      kind: 'update'
      group: BotGroup
      params: (Partial<Roster> & { name?: string; replyMode?: ReplyMode }) | null
      /** The new topic, '' to clear it; null leaves it. */
      topic: string | null
    }

/** Saves a draft's plan; resolves to its group id, or null when nothing changed. A failed
 *  reply-mode change after create rejects with the id in `createdId`, since the channel exists. */
export async function saveEcholChannel(
  planOf: () => EcholChannelSavePlan | null
): Promise<string | null> {
  const plan = planOf()
  if (!plan) {
    return null
  }
  if (plan.kind === 'update') {
    if (plan.params) {
      await callBotGroupRpc<{ group: BotGroup }>(plan.group, 'bots.groups.update', {
        groupId: plan.group.id,
        revision: plan.group.revision,
        ...plan.params
      })
    }
    if (plan.topic !== null) {
      updateEcholChannelMeta(plan.group.id, { topic: plan.topic || undefined })
    }
    await refreshBotGroups()
    return plan.group.id
  }
  const { group } = await callBotGroupRpc<{ group: BotGroup }>(
    plan.host,
    'bots.groups.create',
    plan.params
  )
  if (plan.topic) {
    updateEcholChannelMeta(group.id, { topic: plan.topic })
  }
  try {
    if (plan.replyMode) {
      await callBotGroupRpc<{ group: BotGroup }>(group, 'bots.groups.update', {
        groupId: group.id,
        revision: group.revision,
        replyMode: plan.replyMode
      })
    }
  } catch (error) {
    throw new EcholChannelCreatedError(group.id, error)
  } finally {
    await refreshBotGroups()
  }
  return group.id
}

/** The channel was made, but a follow-up step failed. */
export class EcholChannelCreatedError extends Error {
  constructor(
    readonly createdId: string,
    readonly reason: unknown
  ) {
    super(reason instanceof Error ? reason.message : String(reason))
  }
}
