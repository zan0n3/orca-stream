import { useState, type ReactNode } from 'react'
import { Copy, Ellipsis, ListTree, Loader2, MessageSquareText, Reply } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { refreshBotHostGroups } from '@/lib/bot-group-list'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { botErrorMessage } from '../bots/bot-presentation'
import { openEchol } from './echol-navigation'
import { echolMessageThreadTitle } from './echol-message-thread-title'
import { EcholPinButton } from './EcholPinButton'

export type EcholToolbarMessage = {
  authorName: string
  botId: string | null
  text: string
  at: number
}

function ToolbarButton({
  label,
  pressed,
  disabled,
  onClick,
  children
}: {
  label: string
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          aria-pressed={pressed}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/** Starts a channel thread named after the message and opens it once the group list has it. */
async function replyInThread(channelId: string, group: BotGroup, text: string): Promise<void> {
  const title = echolMessageThreadTitle(text)
  const { threadId } = await callBotGroupRpc<{ group: BotGroup; threadId: string }>(
    group,
    'bots.groups.newThread',
    { groupId: group.id, ...(title ? { title } : {}) }
  )
  await refreshBotHostGroups(group.hostId)
  openEchol(channelId, threadId)
}

/** Slack's hover toolbar on one message: pin, reply in thread, show work, and a More menu. */
export function EcholMessageToolbar({
  channelId,
  threadId,
  group,
  message,
  work,
  onReplyToBot
}: {
  channelId: string
  threadId: string | undefined
  group: BotGroup
  message: EcholToolbarMessage
  /** A bot's turn behind its answer, shown in place of it while open. */
  work?: { open: boolean; toggle: () => void }
  onReplyToBot?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [starting, setStarting] = useState(false)
  const startThread = (): void => {
    setStarting(true)
    void replyInThread(channelId, group, message.text)
      .catch((error: unknown) => toast.error(botErrorMessage(error)))
      .then(() => setStarting(false))
  }
  const copy = (): void => {
    void window.api.ui
      .writeClipboardText(message.text)
      .then(() => toast.success(t('echol.message.copied', 'Copied')))
  }
  return (
    <>
      <EcholPinButton channelId={channelId} threadId={threadId ?? null} message={message} />
      {/* A thread can't hold threads of its own. */}
      {threadId === undefined ? (
        <ToolbarButton
          label={t('echol.message.replyInThread', 'Reply in thread')}
          disabled={starting}
          onClick={startThread}
        >
          {starting ? <Loader2 className="animate-spin" /> : <MessageSquareText />}
        </ToolbarButton>
      ) : null}
      {work ? (
        <ToolbarButton
          label={
            work.open
              ? t('echol.channel.hideWork', 'Hide work')
              : t('echol.channel.showWork', 'Show work')
          }
          pressed={work.open}
          onClick={work.toggle}
        >
          <ListTree />
        </ToolbarButton>
      ) : null}
      <DropdownMenu modal={false}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('echol.message.moreActions', 'More actions')}
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {t('echol.message.moreActions', 'More actions')}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={message.text.trim() === ''} onSelect={copy}>
            <Copy />
            {t('echol.message.copyText', 'Copy text')}
          </DropdownMenuItem>
          {onReplyToBot ? (
            <DropdownMenuItem onSelect={onReplyToBot}>
              <Reply />
              {t('bots.groups.replyToValue', 'Reply to {{value0}}', {
                value0: message.authorName
              })}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
