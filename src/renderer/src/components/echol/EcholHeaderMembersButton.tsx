// Slack's stacked member faces with a count; opens the channel's member list.
import { Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { EcholRosterMember } from './echol-header-roster'
import { EcholHeaderMemberAvatar } from './EcholHeaderMemberAvatar'

const STACKED = 3

export function EcholHeaderMembersButton({
  roster,
  onOpen
}: {
  roster: readonly EcholRosterMember[]
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = t('echol.header.membersCount', 'Members: {{count}}', { count: roster.length })
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="outline" size="xs" className="h-7" aria-label={label} onClick={onOpen}>
          <span className="flex items-center gap-1.5">
            {roster.length === 0 ? (
              <Users className="size-3.5 text-muted-foreground" />
            ) : (
              <span className="flex -space-x-1.5" aria-hidden>
                {roster.slice(0, STACKED).map((member, index) => (
                  <EcholHeaderMemberAvatar
                    key={member.key}
                    member={member}
                    className="size-5 rounded-sm ring-2 ring-background"
                    // Earlier faces sit on top, as in Slack.
                    style={{ zIndex: STACKED - index }}
                  />
                ))}
              </span>
            )}
            <span className="tabular-nums text-muted-foreground">{roster.length}</span>
          </span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {t('echol.header.viewMembers', 'View all members')}
      </TooltipContent>
    </Tooltip>
  )
}
