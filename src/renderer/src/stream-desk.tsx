import './assets/main.css'

import { StrictMode, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { StreamDeskRoot } from './components/stream-desk/StreamDeskRoot'
import { RecoverableRenderErrorBoundary } from './components/error-boundaries/RecoverableRenderErrorBoundary'
import { Toaster } from './components/ui/sonner'
import { TooltipProvider } from './components/ui/tooltip'
import { applyDocumentTheme } from './app-shell/appearance/document-theme'
import { buildAppFontFamily } from './app-shell/appearance/app-font-family'
import { I18nProvider } from './i18n/I18nProvider'
import { useTranslate } from './i18n/use-translate'
import { useAppStore } from './store'
import { useAppStoreKey } from './store/use-app-store-keys'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import { getOrCreateRendererRoot } from './app-shell/startup/react-renderer-root'

// Why: the stream desk is its own BrowserWindow and React root, so it runs its own small bootstrap.

function applyDeskAppearance(settings: GlobalSettings | null): void {
  applyDocumentTheme(settings?.theme ?? 'system', { disableTransitions: false })
  document.documentElement.style.setProperty(
    '--app-font-family',
    buildAppFontFamily(settings?.appFontFamily)
  )
}

let startupSettings: GlobalSettings | null = null
try {
  startupSettings = window.api.settings.getSync()
} catch {
  // Async hydration below covers a failed startup read.
}
if (startupSettings) {
  useAppStore.setState({ settings: startupSettings })
}
applyDeskAppearance(startupSettings)

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Stream desk root element not found.')
}

function DeskSettingsSync(): null {
  const settings = useAppStoreKey('settings')
  useEffect(() => {
    let disposed = false
    const offChanged = window.api.settings.onChanged((updates) => {
      const current = useAppStore.getState().settings
      if (current && !disposed) {
        useAppStore.setState({ settings: { ...current, ...updates } })
      }
    })
    void window.api.settings
      .get()
      .then((next) => {
        if (!disposed) {
          useAppStore.setState({ settings: next })
        }
      })
      .catch(() => undefined)
    return () => {
      disposed = true
      offChanged()
    }
  }, [])
  useEffect(() => {
    applyDeskAppearance(settings)
  }, [settings])
  return null
}

function DeskRoot(): React.JSX.Element {
  const t = useTranslate()
  useTranslation()
  return (
    <RecoverableRenderErrorBoundary
      boundaryId="stream-desk.root"
      // Why right-sidebar: the desk hosts the sidebar's stream panels; no separate telemetry surface.
      surface="right-sidebar"
      title={t('streamDesk.recoverableError.title', 'The stream desk hit an error.')}
      description={t(
        'streamDesk.recoverableError.description',
        'The stream desk could not finish rendering. Retry to remount it, or reopen it.'
      )}
    >
      <StreamDeskRoot />
    </RecoverableRenderErrorBoundary>
  )
}

getOrCreateRendererRoot(rootElement, import.meta.hot?.data).render(
  <StrictMode>
    <I18nProvider>
      <TooltipProvider delayDuration={400}>
        <DeskSettingsSync />
        <DeskRoot />
        <Toaster closeButton toastOptions={{ className: 'font-sans text-sm' }} />
      </TooltipProvider>
    </I18nProvider>
  </StrictMode>
)
