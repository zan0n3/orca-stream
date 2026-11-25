import React, { useLayoutEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import type { YouTubeChatState } from '../../../../shared/youtube-live-chat'

function describeState(state: YouTubeChatState | null): { text: string; warn: boolean } {
  if (!state) {
    return {
      text: translate(
        'auto.components.streamDesk.youtubeUnavailable',
        'YouTube chat is only available in the stream desk opened by Go live.'
      ),
      warn: true
    }
  }
  if (state.status === 'checking') {
    return {
      text: translate(
        'auto.components.streamDesk.youtubeChecking',
        'Looking for a YouTube broadcast on the channel…'
      ),
      warn: false
    }
  }
  if (state.status === 'error') {
    return {
      text: translate(
        'auto.components.streamDesk.youtubeError',
        'Could not check YouTube: {{error}} Retrying every 30 s.',
        { error: state.error ?? '' }
      ),
      warn: true
    }
  }
  if (state.status === 'offline' || !state.videoId) {
    return {
      text: translate(
        'auto.components.streamDesk.youtubeOffline',
        'No YouTube broadcast is live or scheduled on the channel. Checking again every 30 s.'
      ),
      warn: false
    }
  }
  const prefix =
    state.status === 'upcoming'
      ? translate('auto.components.streamDesk.youtubeUpcoming', 'Scheduled broadcast {{id}}', {
          id: state.videoId
        })
      : translate('auto.components.streamDesk.youtubeLive', 'Live on YouTube · {{id}}', {
          id: state.videoId
        })
  const manual =
    state.source === 'manual'
      ? ` ${translate('auto.components.streamDesk.youtubeManual', '(manual video; clear the box and Set to find it automatically)')}`
      : ''
  const page = state.page
  if (!page) {
    return {
      text: `${prefix} · ${translate('auto.components.streamDesk.youtubeLoading', 'loading chat…')}${manual}`,
      warn: false
    }
  }
  if (!page.chatPresent) {
    return {
      text: `${prefix} · ${translate('auto.components.streamDesk.youtubeNoChat', 'chat not available: {{notice}}', { notice: page.notice ?? '' })}${manual}`,
      warn: true
    }
  }
  if (!page.canSend) {
    return {
      text: `${prefix} · ${translate('auto.components.streamDesk.youtubeSignedOut', "not signed in: sign in to YouTube in Orca's browser to chat and moderate.")}${manual}`,
      warn: true
    }
  }
  return {
    text: `${prefix} · ${translate('auto.components.streamDesk.youtubeSignedIn', 'signed in: use the message menus to moderate.')}${manual}`,
    warn: false
  }
}

/** YouTube tab: main lays YouTube's own signed-in popout chat (send + owner mod tools) over the frame. */
export function StreamDeskYouTubeTab({
  state
}: {
  state: YouTubeChatState | null
}): React.JSX.Element {
  const t = useTranslate()
  const frameRef = useRef<HTMLDivElement>(null)
  const [input, setInput] = useState('')
  const [inputError, setInputError] = useState<string | null>(null)
  const showView = Boolean(state?.videoId)

  useLayoutEffect(() => {
    const api = window.api.youtubeChat
    const frame = frameRef.current
    if (!api || !frame) {
      return
    }
    const report = (): void => {
      if (!showView) {
        api.setBounds(null)
        return
      }
      const rect = frame.getBoundingClientRect()
      api.setBounds({ x: rect.left, y: rect.top, width: rect.width, height: rect.height })
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(frame)
    window.addEventListener('resize', report)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', report)
      api.setBounds(null)
    }
  }, [showView])

  const submit = (event: React.FormEvent): void => {
    event.preventDefault()
    setInputError(null)
    void window.api.youtubeChat?.setVideo(input).then(
      (result) => {
        if (result.ok) {
          setInput('')
        } else {
          setInputError(result.error)
        }
      },
      () => setInputError(null)
    )
  }

  const { text, warn } = describeState(state)
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        role="status"
        className={cn(
          'shrink-0 border-b border-border px-4 py-2 text-sm break-words',
          warn ? 'text-destructive' : 'text-muted-foreground'
        )}
      >
        {text}
      </div>
      <div
        ref={frameRef}
        className="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground"
      >
        {showView
          ? null
          : t(
              'auto.components.streamDesk.youtubeEmpty',
              'YouTube chat appears here once the channel has a live or scheduled broadcast.'
            )}
      </div>
      <form
        className="flex shrink-0 flex-col gap-1 border-t border-border bg-card px-4 py-2.5"
        autoComplete="off"
        onSubmit={submit}
      >
        {inputError ? <div className="text-xs text-destructive">{inputError}</div> : null}
        <div className="flex gap-2">
          <Input
            value={input}
            maxLength={200}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t(
              'auto.components.streamDesk.youtubeVideoPlaceholder',
              'Video id or link (empty = find on channel)'
            )}
            aria-label={t(
              'auto.components.streamDesk.youtubeVideoLabel',
              'YouTube video id or link'
            )}
          />
          <Button type="submit" variant="outline">
            {t('auto.components.streamDesk.youtubeSetVideo', 'Set')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void window.api.youtubeChat?.recheck().catch(() => {})}
          >
            <RefreshCw />
            {t('auto.components.streamDesk.youtubeRecheck', 'Check now')}
          </Button>
        </div>
      </form>
    </div>
  )
}
