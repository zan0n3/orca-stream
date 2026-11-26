import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useTranslate } from '@/i18n/use-translate'
import { Label } from '../../ui/label'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { DebouncedSettingsTextInput } from '../form-controls/DebouncedSettingsTextInput'
import { getBotBoardSearchEntry } from './bot-board-search-entry'

export function BotBoardProjectsSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const title = t('auto.components.settings.botBoard.title', 'Bot boards')
  return (
    <SearchableSetting
      title={title}
      description={getBotBoardSearchEntry().description}
      keywords={getBotBoardSearchEntry().keywords}
      className="space-y-2 py-2"
      id="bot-board-projects"
    >
      <Label htmlFor="bot-board-projects-input">{title}</Label>
      <DebouncedSettingsTextInput
        id="bot-board-projects-input"
        value={(settings.botBoardProjects ?? []).join(', ')}
        commit={(next) => updateSettings({ botBoardProjects: next.split(',') })}
        placeholder={t(
          'auto.components.settings.botBoard.placeholder',
          'Project names, separated by commas'
        )}
        spellCheck={false}
        autoComplete="off"
        aria-describedby="bot-board-projects-description"
      />
      <p id="bot-board-projects-description" className="text-xs text-muted-foreground">
        {t(
          'auto.components.settings.botBoard.copy',
          'A bot with a workspace of one of these projects shows a board beside its chat, even before it writes one. Any bot that writes board.html in its home gets one too.'
        )}
      </p>
    </SearchableSetting>
  )
}
