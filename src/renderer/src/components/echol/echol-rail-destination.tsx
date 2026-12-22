import type { AppRailDestinationId } from '@/components/app-rail/app-rail-layout'
import type { Translate } from '@/i18n/use-translate'
import { EcholShellRailIcon } from './EcholShellRailIcon'

type BuiltInRailDestinationId = Exclude<AppRailDestinationId, 'echol'>
type RailIcon<Id> = (
  id: Id,
  size: number,
  strokeWidth?: number,
  className?: string
) => React.ReactNode

/** The rail's label reader, with Echol's own ahead of the built-in pages'. */
export function withEcholRailLabel(
  t: Translate,
  label: (id: BuiltInRailDestinationId) => string
): (id: AppRailDestinationId) => string {
  return (id) => (id === 'echol' ? t('echol.shell.title', 'Echol') : label(id))
}

/** The rail's icon reader, with Echol's own ahead of the built-in pages'. */
export function withEcholRailIcon(
  icon: RailIcon<BuiltInRailDestinationId>
): RailIcon<AppRailDestinationId> {
  return (id, size, strokeWidth, className) =>
    id === 'echol' ? (
      <EcholShellRailIcon size={size} strokeWidth={strokeWidth} />
    ) : (
      icon(id, size, strokeWidth, className)
    )
}
