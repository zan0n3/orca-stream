import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { publishBotGroups } from '@/lib/bot-group-catalog-snapshot'
import { useAppStore } from '@/store'
import { mascotAvatar, type BotMascotId } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { ConfirmationDialogProvider } from '../dismiss/confirmation/confirmation-dialog'
import { EcholCreateChannelDialog } from './EcholCreateChannelDialog'
import { EcholChannelSettingsDialog } from './EcholChannelSettingsDialog'

function bot(id: string, name: string, mascot: BotMascotId): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: id,
    folderWorkspaceId: `fw-${id}`,
    agent: 'claude',
    avatar: mascotAvatar(mascot),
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
}

const BOTS = [
  bot('star', 'Star', 'K2'),
  bot('notes', 'Release notes', 'H1'),
  bot('builds', 'Nightly builds', 'F1')
]
const PURPOSES: Record<string, string> = {
  star: 'Keeps an eye on every project and reports each morning',
  notes: 'Drafts release notes from merged pull requests',
  builds: 'Runs the nightly build and reports failures'
}
const GROUP: BotGroup = {
  id: 'release',
  name: 'release-crew',
  hostId: 'local',
  revision: 3,
  folder: 'group-release-crew',
  folderWorkspaceId: 'fw-release-crew',
  createdAt: 1,
  members: [
    { botId: 'notes', sessionId: 's-notes' },
    { botId: 'builds', sessionId: 's-builds' }
  ],
  replyMode: { kind: 'bot', botId: 'builds' },
  latest: { authorName: 'Nightly builds', text: 'Build green', at: 2 }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function type(selector: string, value: string): void {
  const input = document.querySelector<HTMLInputElement>(selector)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
  input?.dispatchEvent(new Event('input', { bubbles: true }))
}

function clickRow(name: string): void {
  ;[...document.querySelectorAll<HTMLElement>('[role="checkbox"]')]
    .find((row) => row.textContent?.includes(name))
    ?.click()
}

/** 1 · New channel, empty. */
export const createEmpty = defineFixture({
  width: 560,
  setup: () => stubBots(BOTS, PURPOSES),
  render: () => <EcholCreateChannelDialog open onOpenChange={() => {}} onCreated={() => {}} />
})

/** 2 · Typing "Release Notes!" becomes "release-notes!" and says which characters work. */
export const createBadName = defineFixture({
  width: 560,
  setup: () => {
    stubBots(BOTS, PURPOSES, { results: { 'bots.groups.list': { groups: [GROUP] } } })
    publishBotGroups([GROUP])
  },
  render: () => <EcholCreateChannelDialog open onOpenChange={() => {}} onCreated={() => {}} />,
  interact: async () => {
    type('input[placeholder="e.g. release-notes"]', 'Release Notes!')
    clickRow('Star')
    clickRow('Nightly builds')
    await pause(100)
  }
})

/** 3 · A name already taken, two bots picked, one of them answering. */
export const createTaken = defineFixture({
  width: 560,
  setup: () => {
    stubBots(BOTS, PURPOSES, { results: { 'bots.groups.list': { groups: [GROUP] } } })
    publishBotGroups([GROUP])
  },
  render: () => <EcholCreateChannelDialog open onOpenChange={() => {}} onCreated={() => {}} />,
  interact: async () => {
    type('input[placeholder="e.g. release-notes"]', 'Release crew')
    clickRow('Star')
    clickRow('Release notes')
    await pause(100)
  }
})

/** 4 · Channel settings for an existing channel with a topic, starred. */
export const settings = defineFixture({
  width: 560,
  setup: () => {
    useAppStore.setState((state) => ({
      settings: state.settings && {
        ...state.settings,
        echolChannels: { release: { topic: 'Ship notes and nightly builds', starred: true } }
      }
    }))
    stubBots(BOTS, PURPOSES, { results: { 'bots.groups.list': { groups: [GROUP] } } })
    publishBotGroups([GROUP])
  },
  render: () => (
    <ConfirmationDialogProvider>
      <EcholChannelSettingsDialog channelId="release" open onOpenChange={() => {}} />
    </ConfirmationDialogProvider>
  )
})
