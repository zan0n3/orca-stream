import type { SettingsSearchEntry } from '../search/settings-search'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'

export const getBotBoardSearchEntry = createLocalizedCatalog((): SettingsSearchEntry => ({
  title: translate('auto.components.settings.botBoard.search.title', 'Bot boards'),
  description: translate(
    'auto.components.settings.botBoard.search.description',
    'Projects whose bots show a progress board beside their chat.'
  ),
  keywords: [
    ...translateSearchKeyword('auto.components.settings.botBoard.search.keywordBot', 'bot'),
    ...translateSearchKeyword('auto.components.settings.botBoard.search.keywordBoard', 'board'),
    ...translateSearchKeyword(
      'auto.components.settings.botBoard.search.keywordProgress',
      'progress'
    ),
    ...translateSearchKeyword('auto.components.settings.botBoard.search.keywordProject', 'project')
  ]
}))
