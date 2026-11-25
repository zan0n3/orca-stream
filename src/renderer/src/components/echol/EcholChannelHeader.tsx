import { AtSign, ChevronRight, MessagesSquare, Settings2, UserRound, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { Toggle } from '@/components/ui/toggle'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { BotGroupFaceCluster } from '../bots/BotGroupFaceCluster'
import { openEchol } from './echol-navigation'
import { EcholPinsButton } from './EcholPinsButton'

/** Who answers the owner's posts, as the group's reply mode says. */
function EcholChannelReplyMode({
  group,
  onOpenSettings
}: {
  group: BotGroup
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const bots = useBots()
  const mode = group.replyMode
  const only =
    mode.kind === 'bot'
      ? bots.find((bot) => bot.id === mode.botId && bot.hostId === group.hostId)?.name
      : undefined
  const [Icon, label] =
    mode.kind === 'all'
      ? [Users, t('echol.channel.replyModeAll', 'Everyone answers')]
      : mode.kind === 'mentions'
        ? [AtSign, t('echol.channel.replyModeMentions', 'Only @mentioned bots answer')]
        : [
            UserRound,
            only
              ? t('echol.channel.replyModeBot', 'Only {{name}} answers', { name: only })
              : t('echol.channel.replyModeOneBot', 'One bot answers')
          ]
  return (
    <Button
      variant="ghost"
      size="xs"
      className="max-w-56"
      onClick={onOpenSettings}
      aria-label={t('echol.channel.replyModeLabel', 'Replies: {{mode}}', { mode: label })}
    >
      <Icon className="size-3.5 text-muted-foreground" />
      <span className="truncate text-muted-foreground">{label}</span>
    </Button>
  )
}

export function EcholChannelHeader({
  channelId,
  name,
  topic,
  group,
  threadTitle,
  threadsOpen,
  onToggleThreads,
  pinsOpen,
  onPinsOpenChange,
  onOpenSettings
}: {
  channelId: string
  name: string
  topic: string | null
  group: BotGroup
  /** Set while a thread is shown. */
  threadTitle: string | null
  threadsOpen: boolean
  onToggleThreads: () => void
  pinsOpen: boolean
  onPinsOpenChange: (open: boolean) => void
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const bots = useBots()
  const members = bots.filter(
    (bot) => bot.hostId === group.hostId && group.members.some((member) => member.botId === bot.id)
  )
  return (
    <header className="flex min-h-12 shrink-0 items-center gap-3 border-b border-border px-4 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1 text-sm">
          {threadTitle !== null ? (
            <>
              <button
                type="button"
                className="shrink-0 rounded-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                onClick={() => openEchol(channelId)}
              >
                # {name}
              </button>
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate font-semibold text-foreground">{threadTitle}</span>
            </>
          ) : (
            <h1 className="truncate font-semibold text-foreground"># {name}</h1>
          )}
        </div>
        {topic ? <p className="truncate text-xs text-muted-foreground">{topic}</p> : null}
      </div>
      <EcholChannelReplyMode group={group} onOpenSettings={onOpenSettings} />
      <Button
        variant="ghost"
        size="sm"
        onClick={onOpenSettings}
        aria-label={t('echol.channel.membersAndSettings', 'Members and settings')}
      >
        <BotGroupFaceCluster members={members} compact />
        <span className="tabular-nums text-muted-foreground">{members.length}</span>
        <Settings2 className="size-4 text-muted-foreground" />
      </Button>
      <EcholPinsButton channelId={channelId} open={pinsOpen} onOpenChange={onPinsOpenChange} />
      <Toggle
        size="sm"
        aria-label={t('echol.channel.threads', 'Threads')}
        pressed={threadsOpen}
        onPressedChange={onToggleThreads}
      >
        <MessagesSquare className="size-4" />
      </Toggle>
    </header>
  )
}
