import React, { memo, useCallback, useEffect, useRef, useState } from 'react'
import { Circle, Loader2, MonitorPlay, Radio } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { translate } from '@/i18n/i18n'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import {
  streamHealth,
  type StreamPreviewFrame,
  type StreamPreviewState
} from '../../../../shared/stream-preview'
import { formatBitrate, formatPercent, formatTimecode } from './stream-desk-format'
import { useStreamPreview } from './use-stream-desk-data'

// Why: frames arrive ~4/s; older than this means OBS stopped answering screenshots.
const STALE_FRAME_MS = 3000

function healthLabel(health: ReturnType<typeof streamHealth>): string {
  switch (health) {
    case 'good':
      return translate('auto.components.streamDesk.healthGood', 'Healthy')
    case 'warn':
      return translate('auto.components.streamDesk.healthWarn', 'Some dropped frames')
    case 'bad':
      return translate('auto.components.streamDesk.healthBad', 'Unstable connection')
    case 'offline':
      return translate('auto.components.streamDesk.healthOffline', 'Not streaming')
  }
}

function Metric({
  label,
  value,
  tone
}: {
  label: string
  value: string
  tone?: 'warn' | 'bad'
}): React.JSX.Element {
  return (
    <div className="bg-card px-3 py-2.5">
      <div
        className={cn(
          'text-lg font-semibold tabular-nums',
          tone === 'warn' && 'text-status-warning',
          tone === 'bad' && 'text-destructive'
        )}
      >
        {value}
      </div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  )
}

function rateTone(part: number, total: number): 'warn' | 'bad' | undefined {
  const rate = total > 0 ? part / total : 0
  return rate >= 0.05 ? 'bad' : rate >= 0.01 ? 'warn' : undefined
}

const StreamMetrics = memo(function StreamMetrics({
  state
}: {
  state: StreamPreviewState
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const health = streamHealth(state)
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
      <Metric
        label={t('auto.components.streamDesk.health', 'Stream health')}
        value={healthLabel(health)}
        tone={health === 'bad' ? 'bad' : health === 'warn' ? 'warn' : undefined}
      />
      <Metric
        label={t('auto.components.streamDesk.bitrate', 'Bitrate')}
        value={formatBitrate(state.kbps)}
      />
      <Metric
        label={t('auto.components.streamDesk.dropped', 'Dropped (network)')}
        value={`${state.droppedFrames.toLocaleString(intlLocale)} · ${formatPercent(state.droppedFrames, state.totalFrames)}`}
        tone={rateTone(state.droppedFrames, state.totalFrames)}
      />
      <Metric
        label={t('auto.components.streamDesk.fps', 'FPS')}
        value={state.fps === null ? '–' : state.fps.toFixed(0)}
      />
      <Metric
        label={t('auto.components.streamDesk.cpu', 'OBS CPU')}
        value={state.cpuPercent === null ? '–' : `${state.cpuPercent}%`}
      />
      <Metric
        label={t('auto.components.streamDesk.skipped', 'Skipped (render · encoder)')}
        value={`${state.renderSkippedFrames.toLocaleString(intlLocale)} · ${state.encoderSkippedFrames.toLocaleString(intlLocale)}`}
        tone={state.encoderSkippedFrames > 0 || state.renderSkippedFrames > 0 ? 'warn' : undefined}
      />
    </div>
  )
})

/** Stream tab: what viewers see right now (OBS program output), output health and scene switching. */
export function StreamDeskPreviewTab(): React.JSX.Element {
  const t = useTranslate()
  const imgRef = useRef<HTMLImageElement>(null)
  const staleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [hasFrame, setHasFrame] = useState(false)
  const [stale, setStale] = useState(false)
  // Why direct img.src mutation: avoids re-rendering metrics and scene buttons on every preview frame.
  const handleFrame = useCallback((next: StreamPreviewFrame) => {
    if (imgRef.current) {
      imgRef.current.src = next.dataUrl
    }
    setHasFrame((prev) => (prev ? prev : true))
    setStale((prev) => (prev ? false : prev))
    if (staleTimerRef.current) {
      clearTimeout(staleTimerRef.current)
    }
    staleTimerRef.current = setTimeout(() => {
      staleTimerRef.current = null
      setStale(true)
    }, STALE_FRAME_MS)
  }, [])
  useEffect(
    () => () => {
      if (staleTimerRef.current) {
        clearTimeout(staleTimerRef.current)
      }
    },
    []
  )
  const { state, available, setScene } = useStreamPreview(handleFrame)
  return (
    <div className="scrollbar-sleek h-full space-y-4 overflow-y-auto p-4">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-muted">
        <img
          ref={imgRef}
          alt={t('auto.components.streamDesk.previewAlt', 'What viewers see on stream')}
          className={cn('size-full object-contain', !hasFrame && 'hidden', stale && 'opacity-50')}
          draggable={false}
        />
        {!hasFrame ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 px-6 text-center text-sm text-muted-foreground">
            {state.connected || !available ? (
              <MonitorPlay className="size-6 opacity-60" />
            ) : (
              <Loader2 className="size-5 animate-spin" />
            )}
            <span>
              {!available
                ? t(
                    'auto.components.streamDesk.restartNeeded',
                    'Restart Orca to turn on the stream preview.'
                  )
                : state.connected
                  ? t('auto.components.streamDesk.noFrame', 'Waiting for the first frame…')
                  : t(
                      'auto.components.streamDesk.waitingObs',
                      'Waiting for OBS. Open OBS (or press Go live); this tab connects by itself.'
                    )}
            </span>
            {state.error ? <span className="text-xs">{state.error}</span> : null}
          </div>
        ) : null}
        <div className="absolute top-2 left-2 flex items-center gap-1.5">
          {state.streaming ? (
            <Badge variant="destructive">
              <Radio className="size-3" />
              {t('auto.components.streamDesk.live', 'LIVE')}
              <span className="font-normal tabular-nums">{formatTimecode(state.timecode)}</span>
            </Badge>
          ) : null}
          {state.recording ? (
            <Badge variant="secondary">
              <Circle className="size-2.5 fill-destructive text-destructive" />
              {t('auto.components.streamDesk.recording', 'REC')}
            </Badge>
          ) : null}
          {state.reconnecting ? (
            <Badge variant="secondary">
              {t('auto.components.streamDesk.reconnecting', 'Reconnecting…')}
            </Badge>
          ) : null}
          {stale ? (
            <Badge variant="secondary">
              {t('auto.components.streamDesk.previewPaused', 'Preview paused')}
            </Badge>
          ) : null}
        </div>
      </div>

      {state.connected ? <StreamMetrics state={state} /> : null}

      {state.scenes.length > 0 ? (
        <section className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {state.streaming
              ? t('auto.components.streamDesk.scenesLive', 'Scenes · switching goes out live')
              : t('auto.components.streamDesk.scenes', 'Scenes')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {state.scenes.map((scene) => (
              <Button
                key={scene}
                size="sm"
                variant={scene === state.scene ? 'secondary' : 'outline'}
                aria-pressed={scene === state.scene}
                onClick={() => {
                  if (scene !== state.scene) {
                    void setScene(scene).catch(() => {})
                  }
                }}
              >
                {scene}
              </Button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
