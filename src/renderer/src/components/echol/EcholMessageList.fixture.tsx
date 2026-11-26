import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { publishBotGroups } from '@/lib/bot-group-catalog-snapshot'
import { mascotAvatar, type BotMascotId } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup, BotGroupMessage, BotGroupTurn } from '../../../../shared/bots/bot-group'
import { EcholChannelRoom } from './EcholChannelRoom'
import { updateEcholChannelMeta } from './use-echol-channels'
import { writeNativeChatDraftCache } from '../native-chat/drafts/native-chat-draft-views'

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
  createdAt: 1,
  members: [
    { botId: 'star', sessionId: 'bot-group-member-star' },
    { botId: 'notes', sessionId: 'bot-group-member-notes' }
  ],
  replyMode: { kind: 'mentions' },
  latest: { authorName: 'Release notes', text: 'On it', at: at(0, 1) }
}

function turn(botId: 'star' | 'notes', operationId: string, reply: string): BotGroupTurn {
  const member = BOTS.find((entry) => entry.id === botId)!
  return {
    operationId,
    botId,
    botName: member.name,
    avatar: member.avatar,
    agent: 'claude',
    sessionId: `bot-group-member-${botId}`,
    reply
  }
}

function post(sequence: number, createdAt: number, text: string, turns: BotGroupTurn[] = []) {
  return {
    id: `m${sequence}`,
    groupId: GROUP.id,
    sequence,
    author: { kind: 'owner' },
    text,
    createdAt,
    turns
  } satisfies BotGroupMessage
}

const MESSAGES: BotGroupMessage[] = [
  post(1, at(-1, 0), '@Star can you check why the nightly build failed?', [
    turn(
      'star',
      'op1',
      'The nightly failed in `pnpm test`: **2 suites** timed out on the CI runner.\n\n```sh\npnpm test src/main/terminal/terminal-pty.test.ts src/renderer/src/components/bots/bot-group-transcript.test.ts --maxWorkers=2 --reporter=verbose\n```'
    )
  ]),
  post(2, at(0, 0), 'Thanks. Rerun it please.'),
  post(3, at(0, 1), '@everyone and draft the release notes once it is green', [
    turn('star', 'op2', 'Rerunning now. I will post when it is green.'),
    turn('notes', 'op3', 'On it: I will draft from the merged pull requests.')
  ])
]

const settle = () => new Promise((resolve) => setTimeout(resolve, 300))

// Fixture shots can't hover, so draw the hovered row's highlight and toolbar by hand.
async function hoverBotLine(frame: HTMLElement): Promise<void> {
  await settle()
  const line = frame.querySelectorAll<HTMLElement>('[data-echol-line]')[4]
  line?.classList.add('bg-accent/20')
  line?.querySelector<HTMLElement>('[data-echol-toolbar]')?.style.setProperty('opacity', '1')
}

// Selects the draft's first two words and presses Bold, as a person would.
async function boldFirstWords(frame: HTMLElement): Promise<void> {
  await settle()
  const text = frame.querySelector('[data-native-chat-prompt-editor] p')?.firstChild
  const editor = frame.querySelector<HTMLElement>('[data-native-chat-prompt-editor]')
  if (!text || !editor) {
    return
  }
  editor.focus()
  window.getSelection()?.setBaseAndExtent(text, 0, text, 'Ship it'.length)
  await settle()
  frame.querySelector<HTMLElement>('[aria-label="Bold"]')?.click()
  await settle()
}

function scene(interact?: (frame: HTMLElement) => Promise<void>, draft?: string) {
  return defineFixture({
    width: 1000,
    setup: () => {
      stubBots(BOTS, undefined, {
        results: {
          'bots.groups.list': { groups: [GROUP] },
          'bots.groups.read': { group: GROUP, messages: MESSAGES, hasEarlier: false }
        }
      })
      publishBotGroups([GROUP])
      updateEcholChannelMeta(GROUP.id, { lastReadAt: at(0, 0) })
      writeNativeChatDraftCache(`bot-group:${GROUP.id}`, draft ?? '')
    },
    render: () => (
      <div className="flex h-[640px]">
        <EcholChannelRoom
          channelId={GROUP.id}
          channelName={GROUP.name}
          roomGroup={GROUP}
          threadId={undefined}
          channelLatestAt={at(0, 1)}
        />
      </div>
    ),
    interact
  })
}

/** Owner and bot lines over two days, a continued run, the New line and a wide code block. */
export const conversation = scene()

/** A bot's answer under the pointer: its highlight and its hover toolbar. */
export const hoveredBotLine = scene(hoverBotLine)

/** A draft whose first words went bold from the format row; Send turns primary with text. */
export const formattedDraft = scene(boldFirstWords, 'Ship it today')
