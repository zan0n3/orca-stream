import { AtSign, UserRound, Users, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import type { BotGroup } from '../../../../shared/bots/bot-group'

/** Who answers the owner's posts, as the group's reply mode says. */
export function useEcholReplyMode(group: BotGroup): { Icon: LucideIcon; label: string } {
  const t = useTranslate()
  const bots = useBots()
  const mode = group.replyMode
  if (mode.kind === 'all') {
    return { Icon: Users, label: t('echol.channel.replyModeAll', 'Everyone answers') }
  }
  if (mode.kind === 'mentions') {
    return {
      Icon: AtSign,
      label: t('echol.channel.replyModeMentions', 'Only @mentioned bots answer')
    }
  }
  const only = bots.find((bot) => bot.id === mode.botId && bot.hostId === group.hostId)?.name
  return {
    Icon: UserRound,
    label: only
      ? t('echol.channel.replyModeBot', 'Only {{name}} answers', { name: only })
      : t('echol.channel.replyModeOneBot', 'One bot answers')
  }
}

export function EcholHeaderReplyMode({
  group,
  onOpenSettings
}: {
  group: BotGroup
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { Icon, label } = useEcholReplyMode(group)
  return (
    <Button
      variant="ghost"
      size="xs"
      className="max-w-48"
      onClick={onOpenSettings}
      aria-label={t('echol.channel.replyModeLabel', 'Replies: {{mode}}', { mode: label })}
    >
      <Icon className="size-3.5 text-muted-foreground" />
      <span className="truncate text-muted-foreground">{label}</span>
    </Button>
  )
}
