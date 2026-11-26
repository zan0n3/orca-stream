import { defineFixture } from '../../../component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { NATIVE_CHAT_TRANSCRIPT_COLUMN_CLASS } from '../../native-chat/appearance/native-chat-appearance-style'
import { NativeChatWorkingStatus } from '../../native-chat/conversation/turns/NativeChatWorkingStatus'
import { BotBoardPanel } from './BotBoardPanel'

const FRAME = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" fill="#27433a"/><circle cx="90" cy="60" r="22" fill="#d9a441"/><rect x="170" y="40" width="90" height="40" fill="#8fb7a5"/></svg>'
)}`

const BOARD = `<h2>JOL progress</h2>
<div class="sub">Playtest build <code>20261125.0011</code> · updated 00:30 by Faanie</div>
<p><button data-action="play">&#9654; Play build 20261125.0011</button></p>
<div class="cols"><div>
<h3>First slice: one full skirmish</h3>
<div class="row"><b>J3</b><span>Units and combat</span><i class="chip ok">done</i></div>
<div class="row"><b>J5</b><span>View and controls</span><i class="chip wip">with you to play</i></div>
<div class="row"><b>J6</b><span>Skirmish AI</span><i class="chip bad">fails its gate</i></div>
<h3>Needs you</h3>
<ul><li>Play the build and say what is wrong</li><li>How the menu song feels</li></ul>
</div><div>
<h3>Latest match film</h3>
<img src="${FRAME}" alt="Frame from the match">
<div class="row"><span>Kimi: assembles the world</span><i class="chip">idle 16 min</i></div>
</div></div>`

const BOT = { hostId: 'local', id: 'faanie' } as const

function Pane({ html }: { html: string | null }): React.JSX.Element {
  return (
    <ConfirmationDialogProvider>
      <div data-native-chat-root className="native-chat-appearance h-[560px] bg-chat-canvas">
        <div className="px-4 pt-10">
          <div className={NATIVE_CHAT_TRANSCRIPT_COLUMN_CLASS}>
            <NativeChatWorkingStatus
              bot={{ name: 'Faanie', src: null, fallback: 'F', large: true }}
              startedAt={null}
              workedSeconds={95}
            />
            <p className="text-sm">The chat column keeps its width on the left of the pane.</p>
          </div>
        </div>
        <BotBoardPanel
          bot={BOT}
          botName="Faanie"
          document={html === null ? null : { revision: 'a'.repeat(32), html }}
          sendAsOwner={async () => true}
          layout="46rem"
        />
      </div>
    </ConfirmationDialogProvider>
  )
}

export const board = defineFixture({ width: 1560, render: () => <Pane html={BOARD} /> })
export const empty = defineFixture({ width: 1560, render: () => <Pane html={null} /> })
