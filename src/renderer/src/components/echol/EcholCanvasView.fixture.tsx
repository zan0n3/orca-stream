import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { botRefKey } from '@/lib/bot-hosts'
import { mascotAvatar } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import type { BotBoardState } from '../bots/board/use-bot-board'
import { EcholCanvasView } from './EcholCanvasView'
import type { EcholCanvasBots } from './echol-canvas-bots'

function fixtureBot(id: string, name: string, mascot: Parameters<typeof mascotAvatar>[0]): Bot {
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

const faanie = fixtureBot('faanie', 'Faanie', 'M1')
const scout = fixtureBot('scout', 'Scout', 'S2')
const UPDATED = Date.UTC(2026, 10, 25, 9, 30)

const BOARD = `<h2>JOL progress</h2>
<div class="sub">Playtest build <code>20261125.0011</code> · updated by Faanie</div>
<p><button data-action="play">&#9654; Play build 20261125.0011</button></p>
<div class="cols"><div>
<h3>First slice: one full skirmish</h3>
<div class="row"><b>J3</b><span>Units and combat</span><i class="chip ok">done</i></div>
<div class="row"><b>J5</b><span>View and controls</span><i class="chip wip">with you to play</i></div>
<div class="row"><b>J6</b><span>Skirmish AI</span><i class="chip bad">fails its gate</i></div>
</div><div>
<h3>Needs you</h3>
<ul><li>Play the build and say what is wrong</li><li>How the menu song feels</li></ul>
<h3>Next</h3>
<div class="row"><b>J7</b><span>Fog of war</span><i class="chip">queued</i></div>
<div class="row"><b>J8</b><span>Save and load</span><i class="chip">queued</i></div>
</div></div>`

function canvasOf(
  bots: Bot[],
  states: BotBoardState[],
  replying: Bot | null = null
): EcholCanvasBots {
  return {
    bots,
    boards: new Map(bots.map((bot, index) => [botRefKey(bot), states[index]])),
    replyingKey: replying ? botRefKey(replying) : null
  }
}

const board: BotBoardState = {
  status: 'board',
  view: { document: { revision: 'a'.repeat(32), html: BOARD, updatedAt: UPDATED } }
}

function Pane({ canvas }: { canvas: EcholCanvasBots }): React.JSX.Element {
  return (
    <ConfirmationDialogProvider>
      <div className="h-[520px]">
        <EcholCanvasView canvas={canvas} />
      </div>
    </ConfirmationDialogProvider>
  )
}

const setup = (): void => stubBots([faanie, scout])

export const single = defineFixture({
  width: 1100,
  setup,
  render: () => <Pane canvas={canvasOf([faanie, scout], [board, { status: 'none' }])} />
})

export const several = defineFixture({
  width: 1100,
  setup,
  render: () => <Pane canvas={canvasOf([faanie, scout], [board, board], faanie)} />
})

export const notWritten = defineFixture({
  width: 800,
  setup,
  render: () => <Pane canvas={canvasOf([scout], [{ status: 'board', view: { document: null } }])} />
})

export const none = defineFixture({
  width: 800,
  setup,
  render: () => <Pane canvas={canvasOf([scout], [{ status: 'none' }])} />
})
