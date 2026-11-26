import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { publishBotGroups } from '@/lib/bot-group-catalog-snapshot'
import { useAppStore } from '@/store'
import { mascotAvatar, type BotMascotId } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup, BotGroupMessage, BotGroupTurn } from '../../../../shared/bots/bot-group'
import { EcholChannelView } from './EcholChannelView'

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

const BOTS = [bot('star', 'Star', 'K2'), bot('notes', 'Release notes', 'H1')]
const DAY = 24 * 60 * 60_000
const today = new Date()
today.setHours(10, 0, 0, 0)
const at = (dayOffset: number, minutes: number) =>
  today.getTime() + dayOffset * DAY + minutes * 60_000

const GROUP: BotGroup = {
  id: 'crew',
  name: 'release-crew',
  hostId: 'local',
  revision: 1,
  folder: 'group-release-crew',
  folderWorkspaceId: 'fw-release-crew',
  createdAt: at(-14, 0),
  members: [
    { botId: 'star', sessionId: 'bot-group-member-star' },
    { botId: 'notes', sessionId: 'bot-group-member-notes' }
  ],
  threads: [
    { id: 'thread-a', createdAt: at(-1, 30), members: [], title: 'Why did the nightly fail?' },
    { id: 'thread-b', createdAt: at(0, 5), members: [] }
  ],
  replyMode: { kind: 'mentions' },
  latest: { authorName: 'Star', text: 'Done.', at: at(0, 12) }
}

function turn(botId: 'star' | 'notes', operationId: string, reply?: string): BotGroupTurn {
  const member = BOTS.find((entry) => entry.id === botId)!
  return {
    operationId,
    botId,
    botName: member.name,
    avatar: member.avatar,
    agent: 'claude',
    sessionId: `bot-group-member-${botId}`,
    ...(reply === undefined ? {} : { reply })
  }
}

function post(
  sequence: number,
  createdAt: number,
  text: string,
  turns: BotGroupTurn[] = []
): BotGroupMessage {
  return {
    id: `m${sequence}`,
    groupId: GROUP.id,
    sequence,
    author: { kind: 'owner' },
    text,
    createdAt,
    turns
  }
}

const MESSAGES: BotGroupMessage[] = [
  post(1, at(-1, 0), '@Star can you check why the nightly build failed?', [
    turn(
      'star',
      'op1',
      'The nightly failed in `pnpm test`: **2 suites** timed out on the CI runner.\n\n- `terminal-pty.test.ts`\n- `bot-group-transcript.test.ts`'
    )
  ]),
  post(2, at(0, 0), 'Thanks. Rerun it please.'),
  post(3, at(0, 1), '@everyone and draft the release notes once it is green', [
    turn('star', 'op2', 'Rerunning now. I will post when it is green.'),
    turn('notes', 'op3', 'On it: I will draft from the merged pull requests.')
  ])
]

function scene(
  messages: BotGroupMessage[],
  threadId: string | null = null,
  interact?: () => Promise<void>
) {
  return defineFixture({
    width: 1100,
    interact,
    setup: () => {
      useAppStore.setState((state) => ({
        settings: state.settings && {
          ...state.settings,
          echolChannels: {
            crew: { topic: 'Nightly builds, release notes and the go/no-go call', starred: true }
          }
        }
      }))
      stubBots(BOTS, undefined, {
        results: {
          'bots.groups.list': { groups: [GROUP] },
          'bots.groups.read': { group: GROUP, messages, hasEarlier: false }
        }
      })
      publishBotGroups([GROUP])
    },
    render: () => (
      <div className="h-[720px]">
        <EcholChannelView channelId={GROUP.id} threadId={threadId} />
      </div>
    )
  })
}

/** A channel with history over two days: grouped lines, day rules, bot replies in markdown. */
export const conversation = scene(MESSAGES)

/** A new channel: the empty state. */
export const empty = scene([])

/** A thread open in the flyout, the channel still in the main pane. */
export const inThread = scene(MESSAGES, 'thread-a')

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The threads flyout listing the channel's threads. */
export const threadList = scene(MESSAGES, null, async () => {
  document.querySelector<HTMLElement>('button[aria-label="Threads"]')?.click()
  await pause(100)
})

/** The kebab menu open. */
export const moreMenu = scene(MESSAGES, null, async () => {
  const trigger = document.querySelector<HTMLElement>('button[aria-label="More channel actions"]')
  trigger?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  await pause(150)
})

/** Channel details from the channel's name, on Members. */
export const detailsMembers = scene(MESSAGES, null, async () => {
  document
    .querySelector<HTMLElement>(
      'button[aria-label="View all members"], button[aria-label^="Members:"]'
    )
    ?.click()
  await pause(200)
})

/** Channel details, About. */
export const detailsAbout = scene(MESSAGES, null, async () => {
  document.querySelector<HTMLElement>('button[aria-label^="Details for"]')?.click()
  await pause(200)
})
