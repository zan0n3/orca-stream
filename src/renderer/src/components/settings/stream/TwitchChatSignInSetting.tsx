import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../ui/button'
import { Label } from '../../ui/label'
import { DebouncedSettingsTextInput } from '../form-controls/DebouncedSettingsTextInput'
import { useTwitchChatAuth } from '../../right-sidebar/use-twitch-chat-auth'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'

const TWITCH_APP_CONSOLE_URL = 'https://dev.twitch.tv/console/apps/create'

type TwitchChatSignInSettingProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

function TwitchChatSignInStatus({ hasClientId }: { hasClientId: boolean }): React.JSX.Element {
  const t = useTranslate()
  const auth = useTwitchChatAuth()

  if (auth?.state === 'signed-in') {
    return (
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          {t('auto.components.settings.twitchChat.signedInAs', 'Signed in as {{login}}.', {
            login: auth.login
          })}
        </p>
        <Button variant="outline" size="xs" onClick={() => void window.api.twitchChat.signOut()}>
          {t('auto.components.settings.twitchChat.signOut', 'Sign out')}
        </Button>
      </div>
    )
  }

  if (auth?.state === 'pending') {
    return (
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {t(
            'auto.components.settings.twitchChat.enterCode',
            'On Twitch, approve the sign-in with this code:'
          )}{' '}
          <span className="font-mono font-semibold text-foreground">{auth.userCode}</span>
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="xs"
            onClick={() => openAppHttpLink(auth.verificationUri, { destination: 'system' })}
          >
            {t('auto.components.settings.twitchChat.openTwitch', 'Open Twitch')}
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => void window.api.twitchChat.cancelSignIn()}
          >
            {t('auto.components.settings.twitchChat.cancelSignIn', 'Cancel')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      <Button
        variant="outline"
        size="xs"
        disabled={!hasClientId}
        onClick={() => void window.api.twitchChat.startSignIn()}
      >
        {t('auto.components.settings.twitchChat.signIn', 'Sign in with Twitch')}
      </Button>
      {auth?.error ? <p className="text-xs text-destructive">{auth.error}</p> : null}
    </div>
  )
}

export function TwitchChatSignInSetting({
  settings,
  updateSettings
}: TwitchChatSignInSettingProps): React.JSX.Element {
  const t = useTranslate()
  const clientId = settings.twitchChatClientId ?? ''

  return (
    <div className="space-y-2">
      <Label htmlFor="twitch-chat-client-id">
        {t('auto.components.settings.twitchChat.chatBackLabel', 'Chat as yourself')}
      </Label>
      <p className="text-xs text-muted-foreground">
        {t(
          'auto.components.settings.twitchChat.clientIdHint',
          'To send messages, register a Twitch app (Client Type: Public, OAuth redirect http://localhost) and paste its Client ID.'
        )}
      </p>
      <Button
        variant="outline"
        size="xs"
        onClick={() => openAppHttpLink(TWITCH_APP_CONSOLE_URL, { destination: 'system' })}
      >
        {t('auto.components.settings.twitchChat.registerApp', 'Register an app')}
      </Button>
      <DebouncedSettingsTextInput
        id="twitch-chat-client-id"
        value={clientId}
        commit={(next) => updateSettings({ twitchChatClientId: next })}
        placeholder={t('auto.components.settings.twitchChat.clientIdPlaceholder', 'Client ID')}
        spellCheck={false}
        autoComplete="off"
      />
      <TwitchChatSignInStatus hasClientId={clientId.trim() !== ''} />
    </div>
  )
}
