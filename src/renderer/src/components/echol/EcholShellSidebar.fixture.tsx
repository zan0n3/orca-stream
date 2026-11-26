import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { structuredAgentSessionStatusPaneKey } from '../../../../shared/agent-session/view/structured-agent-session-tab'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import { mascotAvatar, type BotMascotId } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { EcholShellSidebar } from './EcholShellSidebar'

const now = Date.now()

function bot(id: string, name: string, mascot: BotMascotId, paused = false): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: id,
    folderWorkspaceId: `fw-${id}`,
    agent: 'claude',
    avatar: mascotAvatar(mascot),
    paused,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: `chat-${id}`,
    createdAt: 1,
    updatedAt: 1
  }
}

const STAR = bot('star', 'Star', 'K2')
const NOTES = bot('notes', 'Release notes', 'H1')
const TRIAGE = bot('triage', 'Support triage', 'K2')
const DISK = bot('disk', 'Disk Space', 'H1', true)

function channel(
  id: string,
  name: string,
  fields: Partial<Pick<EcholChannelSummary, 'unread' | 'starred' | 'muted'>> & {
    text?: string
  } = {}
): EcholChannelSummary {
  const latest = { authorName: 'Star', text: fields.text ?? 'Done.', at: now - 60_000 }
  const group: BotGroup = {
    id,
    name,
    hostId: 'local',
    revision: 1,
    folder: `group-${id}`,
    folderWorkspaceId: `fw-group-${id}`,
    createdAt: 1,
    members: [{ botId: 'star', sessionId: `member-${id}` }],
    threads: [],
    replyMode: { kind: 'mentions' },
    latest
  }
  return {
    id,
    name,
    topic: null,
    group,
    memberBotIds: ['star'],
    latest,
    unread: fields.unread ?? false,
    starred: fields.starred ?? false,
    muted: fields.muted ?? false
  }
}

const CHANNELS = [
  channel('crew', 'release-crew', { starred: true }),
  channel('ops', 'ops', { unread: true, text: '@You the deploy needs a yes' }),
  channel('support', 'support-inbox', { unread: true }),
  channel('general', 'general'),
  channel('random', 'random', { unread: true, muted: true }),
  channel('long', 'quarterly-planning-and-investor-update')
]

function working(owner: Bot): AgentStatusEntry {
  return {
    paneKey: structuredAgentSessionStatusPaneKey(`chat-${owner.id}`),
    worktreeId: folderWorkspaceKey(owner.folderWorkspaceId),
    agentType: 'claude',
    prompt: '',
    state: 'working',
    updatedAt: now - 5_000,
    stateStartedAt: now - 5_000,
    stateHistory: []
  }
}

export const sidebar = defineFixture({
  width: 260,
  store: {
    agentStatusByPaneKey: acceptedAgentStatuses(
      [working(STAR), working(TRIAGE)].map((entry) => [entry.paneKey, entry])
    )
  },
  setup: () => stubBots([STAR, NOTES, TRIAGE, DISK]),
  render: () => (
    <div className="flex h-[560px] flex-col border-r border-worktree-sidebar-border bg-worktree-sidebar">
      <EcholShellSidebar
        channels={CHANNELS}
        selectedChannelId="crew"
        onAddChannel={() => {}}
        onEditProfile={() => {}}
      />
    </div>
  )
})

export const workspaceMenu = defineFixture({
  width: 300,
  setup: () => stubBots([STAR]),
  render: () => (
    <div className="flex h-[260px] flex-col bg-worktree-sidebar">
      <EcholShellSidebar
        channels={CHANNELS.slice(0, 2)}
        selectedChannelId="crew"
        onAddChannel={() => {}}
        onEditProfile={() => {}}
      />
    </div>
  ),
  interact: async () => {
    const trigger = document.querySelector<HTMLElement>('header [aria-haspopup="menu"]')
    trigger?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
})
