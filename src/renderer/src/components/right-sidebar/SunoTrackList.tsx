import React, { useState } from 'react'
import {
  FolderOpen,
  Headphones,
  ListPlus,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Square,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { SunoTrack } from '../../../../shared/suno-music'
import { SunoIconAction } from './SunoIconAction'
import { SunoStreamQueue } from './SunoStreamQueue'
import { useSunoPreview, useSunoStream, type useSunoTracks } from './use-suno-music'

function trackMeta(track: SunoTrack, intlLocale: string): string {
  const megabytes = (track.sizeBytes / (1024 * 1024)).toLocaleString(intlLocale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })
  return `${new Date(track.addedAt).toLocaleDateString(intlLocale)} · ${megabytes} MB`
}

/** Songs in the Suno folder: preview privately, then send one to OBS (music input fades under it). */
export function SunoTrackList({
  library
}: {
  library: ReturnType<typeof useSunoTracks>
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const { tracks, loading, importing, refresh, importLink } = library
  const stream = useSunoStream()
  const preview = useSunoPreview()
  const [link, setLink] = useState('')
  const onStream = stream.state.playing
  const titleOf = (fileName: string): string =>
    tracks.find((track) => track.fileName === fileName)?.title ?? fileName

  const sendToStream = (fileName: string): void => {
    // Why: hearing the preview and the stream copy at once is confusing.
    preview.close()
    stream.play(fileName)
  }

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t('auto.components.right.sidebar.SunoPanel.songs', 'Songs')}
        </span>
        <span className="flex items-center gap-1">
          <SunoIconAction
            label={t('auto.components.right.sidebar.SunoPanel.refresh', 'Refresh')}
            onClick={refresh}
          >
            <RefreshCw />
          </SunoIconAction>
          <SunoIconAction
            label={t('auto.components.right.sidebar.SunoPanel.openFolder', 'Open song folder')}
            onClick={() => void window.api.sunoMusic.openFolder()}
          >
            <FolderOpen />
          </SunoIconAction>
        </span>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void importLink(link).then((added) => added && setLink(''))
        }}
      >
        <Input
          value={link}
          disabled={importing}
          aria-label={t('auto.components.right.sidebar.SunoPanel.linkLabel', 'Suno song link')}
          placeholder={t(
            'auto.components.right.sidebar.SunoPanel.linkPlaceholder',
            'Paste a suno.com song link'
          )}
          onChange={(event) => setLink(event.target.value)}
        />
        <Button type="submit" variant="outline" size="sm" disabled={importing || !link.trim()}>
          {importing ? <Loader2 className="animate-spin" /> : <Plus />}
          {t('auto.components.right.sidebar.SunoPanel.add', 'Add')}
        </Button>
      </form>

      <SunoStreamQueue stream={stream} titleOf={titleOf} />
      {stream.state.error ? (
        <p role="alert" className="text-xs text-destructive">
          {stream.state.error}
        </p>
      ) : null}

      {!loading && tracks.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">
          {t(
            'auto.components.right.sidebar.SunoPanel.empty',
            'No songs yet. Paste a Suno link above, or save MP3s into the song folder.'
          )}
        </p>
      ) : null}

      <ul className="space-y-1">
        {tracks.map((track) => {
          const previewing = preview.file === track.fileName
          const live = onStream === track.fileName
          return (
            <li key={track.fileName} className="rounded-md px-2 py-1.5 hover:bg-accent">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-foreground">{track.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {trackMeta(track, intlLocale)}
                  </p>
                </div>
                <SunoIconAction
                  label={
                    previewing
                      ? t('auto.components.right.sidebar.SunoPanel.closePreview', 'Close preview')
                      : t(
                          'auto.components.right.sidebar.SunoPanel.preview',
                          'Preview (only you hear it)'
                        )
                  }
                  onClick={() => (previewing ? preview.close() : preview.open(track.fileName))}
                >
                  {previewing ? <X /> : <Headphones />}
                </SunoIconAction>
                {stream.canQueue ? (
                  <SunoIconAction
                    label={t(
                      'auto.components.right.sidebar.SunoPanel.addToQueue',
                      'Add to stream queue'
                    )}
                    disabled={stream.state.busy}
                    onClick={() => {
                      preview.close()
                      stream.enqueue(track.fileName)
                    }}
                  >
                    <ListPlus />
                  </SunoIconAction>
                ) : null}
                {live ? (
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={stream.state.busy}
                    onClick={stream.stop}
                  >
                    <Square />
                    {t('auto.components.right.sidebar.SunoPanel.stop', 'Stop')}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={stream.state.busy}
                    onClick={() => sendToStream(track.fileName)}
                  >
                    {stream.state.busy ? <Loader2 className="animate-spin" /> : <Radio />}
                    {t('auto.components.right.sidebar.SunoPanel.send', 'Send to stream')}
                  </Button>
                )}
              </div>
              {previewing && preview.url ? (
                <audio
                  controls
                  autoPlay
                  src={preview.url}
                  className="mt-1.5 h-8 w-full"
                  onEnded={preview.close}
                />
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
