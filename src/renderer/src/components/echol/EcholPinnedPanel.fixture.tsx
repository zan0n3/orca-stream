import { defineFixture } from '../../component-fixtures/component-fixture'
import { useAppStore } from '@/store'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { mascotAvatar } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import type { EcholPin } from '../../../../shared/echol/echol-pins'
import { EcholPinnedPanel } from './EcholPinnedPanel'
import { EcholPinsButton } from './EcholPinsButton'

const scout: Bot = {
  id: 'bot-scout',
  name: 'Scout',
  hostId: 'local',
  folder: 'scout',
  folderWorkspaceId: 'fw-scout',
  agent: 'claude',
  avatar: mascotAvatar('M1'),
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: null,
  createdAt: 1,
  updatedAt: 1
}

const AT = Date.UTC(2026, 10, 25, 14, 30)

const pins: EcholPin[] = [
  {
    id: 'a',
    channelId: 'c1',
    threadId: null,
    authorName: 'Scout',
    botId: scout.id,
    text: 'The build fails because **`pnpm`** is pinned to an older major.\n\n- Bump `packageManager`\n- Rerun `pnpm install`',
    pinnedAt: AT + 60_000,
    sourceAt: AT
  },
  {
    id: 'b',
    channelId: 'c1',
    threadId: 't1',
    authorName: 'Archivist',
    botId: null,
    text: 'Stream schedule: Tuesdays and Thursdays at 19:00 UTC.',
    pinnedAt: AT,
    sourceAt: AT - 86_400_000
  }
]

function withPins(next: EcholPin[]): () => void {
  return () => {
    stubBots([scout])
    const { settings } = useAppStore.getState()
    if (settings) {
      useAppStore.setState({
        settings: { ...settings, echolPins: next.length ? { c1: next } : {} }
      })
    }
  }
}

export const pinned = defineFixture({
  width: 340,
  setup: withPins(pins),
  render: () => (
    <div className="flex h-[420px] flex-col">
      <div className="flex justify-end p-1">
        <EcholPinsButton channelId="c1" open onOpenChange={() => {}} />
      </div>
      <EcholPinnedPanel channelId="c1" onJump={() => {}} />
    </div>
  )
})

export const empty = defineFixture({
  width: 340,
  setup: withPins([]),
  render: () => (
    <div className="flex h-[200px] flex-col">
      <EcholPinnedPanel channelId="c1" />
    </div>
  )
})
