import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { callBotRpc, type BotRef } from '@/lib/bot-hosts'
import './bot-board.css'
import type { BotBoardLayout } from './bot-board-room'
import { NativeChatVisualFrame } from '../../native-chat/media/visuals/NativeChatVisualFrame'
import {
  BOT_BOARD_ACTION_SETTLED_MESSAGE,
  botBoardFrameHtml,
  readBotBoardActionMessage,
  type BotBoardActResult,
  type BotBoardDocument
} from '../../../../../shared/bots/bot-board'

/** How long a started action's button stays on "Starting…". */
const STARTING_HOLD_MS = 4_000

const PLAIN_ARGUMENT = /^[\w@%+=:,./\\-]+$/

// Anything but a plain word is quoted: a space, quote, ~ or control character would read as something else.
function approvalText(words: readonly string[]): string {
  return words.map((word) => (PLAIN_ARGUMENT.test(word) ? word : JSON.stringify(word))).join(' ')
}

/** A bot's board beside its chat: the page it wrote, framed like a chat visual, scrolling on its own. */
export function BotBoardPanel({
  bot,
  botName,
  document: board,
  sendAsOwner,
  layout,
  empty,
  className
}: {
  bot: BotRef
  botName: string
  /** Null until the bot writes its page. */
  document: BotBoardDocument | null
  /** Sends a chat message as the owner; false when the chat refused it. */
  sendAsOwner: (text: string) => Promise<boolean>
  /** Beside a chat; omitted, the panel fills the box its parent gives it. */
  layout?: BotBoardLayout
  /** Shown until the bot writes its page. */
  empty?: React.ReactNode
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [retired, setRetired] = useState<string | null>(null)
  const startingLabel = t('bots.board.starting', 'Starting…')
  const framed = useMemo(
    () =>
      board
        ? {
            revision: board.revision,
            html: botBoardFrameHtml(board.html, startingLabel),
            path: ''
          }
        : null,
    [board, startingLabel]
  )
  const { hostId, id: botId } = bot

  const act = useCallback(
    async (action: string): Promise<void> => {
      const call = (approval?: string): Promise<BotBoardActResult> =>
        callBotRpc<BotBoardActResult>({ hostId }, 'bots.board.act', {
          botId,
          action,
          ...(approval ? { approval } : {})
        })
      let result = await call()
      if (result.status === 'needs-approval') {
        const approved = await confirm({
          title: t('bots.board.approve.title', 'Let {{name}}’s board run this?', {
            name: botName
          }),
          description: t(
            'bots.board.approve.description',
            'The button runs this command on {{name}}’s computer. You are asked again only if the command changes.',
            { name: botName }
          ),
          details: (
            <pre className="max-h-40 scrollbar-sleek overflow-auto rounded-md bg-muted px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap">
              {`${approvalText(result.command)}\n${approvalText([result.cwd])}`}
            </pre>
          ),
          confirmLabel: t('bots.board.approve.action', 'Allow and run'),
          initialFocus: 'cancel'
        })
        if (!approved) {
          return
        }
        result = await call(result.approval)
      }
      if (result.status === 'message') {
        if (!(await sendAsOwner(result.text))) {
          toast.error(t('bots.board.messageRefused', 'The chat can’t take a message right now.'))
        }
      } else if (result.status === 'started') {
        await new Promise((resolve) => setTimeout(resolve, STARTING_HOLD_MS))
      } else if (result.status === 'running') {
        toast.message(t('bots.board.running', 'Already running.'))
      } else if (result.status === 'unknown-action') {
        toast.error(
          t('bots.board.unknownAction', '{{name}} has not declared the action “{{action}}”.', {
            name: botName,
            action
          })
        )
      } else if (result.status === 'failed') {
        toast.error(result.reason)
      }
    },
    [botId, botName, confirm, hostId, sendAsOwner, t]
  )

  useEffect(() => {
    const pending = new Set<string>()
    const onMessage = (event: MessageEvent): void => {
      const frame = boxRef.current?.querySelector('iframe')
      if (!frame || event.source !== frame.contentWindow) {
        return
      }
      const action = readBotBoardActionMessage(event.data)
      // Why: only a press in this focused frame may act; a page's own script cannot press for the owner.
      if (
        action === null ||
        pending.has(action) ||
        window.document.activeElement !== frame ||
        navigator.userActivation?.isActive !== true
      ) {
        return
      }
      pending.add(action)
      void act(action)
        .catch(() => toast.error(t('bots.board.actFailed', 'The board could not reach its bot.')))
        .finally(() => {
          pending.delete(action)
          boxRef.current
            ?.querySelector('iframe')
            ?.contentWindow?.postMessage({ type: BOT_BOARD_ACTION_SETTLED_MESSAGE, action }, '*')
        })
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [act, t])

  const shown = framed !== null && retired !== framed.revision
  return (
    <aside
      ref={boxRef}
      data-bot-board={shown ? 'shown' : 'empty'}
      data-bot-board-layout={layout}
      aria-label={t('bots.board.label', '{{name}}’s board', { name: botName })}
      className={cn(
        'scrollbar-sleek overflow-x-hidden overflow-y-auto bg-card text-card-foreground',
        layout && 'rounded-xl border border-border',
        className
      )}
    >
      {shown ? (
        <NativeChatVisualFrame
          document={framed}
          title={t('bots.board.label', '{{name}}’s board', { name: botName })}
          themeScope={boxRef}
          onRetired={() => setRetired(framed.revision)}
        />
      ) : empty !== undefined ? (
        empty
      ) : (
        <p className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
          {t('bots.board.empty', 'No board yet')}
        </p>
      )}
    </aside>
  )
}
