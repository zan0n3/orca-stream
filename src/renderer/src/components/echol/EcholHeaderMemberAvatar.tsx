import { BotAvatar, CarriedBotAvatar } from '../bots/BotAvatar'
import type { EcholRosterMember } from './echol-header-roster'

export function EcholHeaderMemberAvatar({
  member,
  className,
  style
}: {
  member: EcholRosterMember
  className?: string
  style?: React.CSSProperties
}): React.JSX.Element {
  return member.kind === 'local' ? (
    <BotAvatar bot={member.bot} className={className} style={style} />
  ) : (
    <span className="relative flex" style={style}>
      <CarriedBotAvatar name={member.name} avatar={member.member.avatar} className={className} />
    </span>
  )
}
