import React from 'react'
import { ArrowDown, ArrowUp, Play, Radio, SkipForward, Square, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { SunoIconAction } from './SunoIconAction'
import type { SunoStreamControls } from './use-suno-music'

/** What is on stream now and the songs queued after it. */
export function SunoStreamQueue({
  stream,
  titleOf
}: {
  stream: SunoStreamControls
  titleOf: (fileName: string) => string
}): React.JSX.Element | null {
  const { playing, busy, queue } = stream.state
  if (!playing && queue.length === 0) {
    return null
  }
  return (
    <div className="space-y-1.5 rounded-md border border-border px-2 py-1.5 text-xs">
      {playing ? (
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <Radio className="size-3 shrink-0 text-destructive" />
            <span className="truncate">
              {translate(
                'auto.components.right.sidebar.SunoPanel.onStream',
                'On stream: {{title}}',
                {
                  title: titleOf(playing)
                }
              )}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {queue.length > 0 ? (
              <SunoIconAction
                label={translate(
                  'auto.components.right.sidebar.SunoPanel.skip',
                  'Skip to next song'
                )}
                disabled={busy}
                onClick={stream.skip}
              >
                <SkipForward />
              </SunoIconAction>
            ) : null}
            <Button variant="secondary" size="xs" disabled={busy} onClick={stream.stop}>
              <Square />
              {translate('auto.components.right.sidebar.SunoPanel.stop', 'Stop')}
            </Button>
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">
            {translate(
              'auto.components.right.sidebar.SunoPanel.queueWaiting',
              'Queue paused; Spotify is back on.'
            )}
          </span>
          <Button variant="outline" size="xs" disabled={busy} onClick={stream.skip}>
            <Play />
            {translate('auto.components.right.sidebar.SunoPanel.playQueue', 'Play queue')}
          </Button>
        </div>
      )}
      {queue.length > 0 ? (
        <div className="space-y-0.5">
          <div className="text-[11px] text-muted-foreground">
            {translate('auto.components.right.sidebar.SunoPanel.upNext', 'Up next')}
          </div>
          <ol>
            {queue.map(({ id, fileName }, index) => (
              <li key={id} className="flex items-center gap-1">
                <span className="w-4 shrink-0 text-right text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{titleOf(fileName)}</span>
                <SunoIconAction
                  label={translate('auto.components.right.sidebar.SunoPanel.moveUp', 'Move up')}
                  disabled={index === 0}
                  onClick={() => stream.moveInQueue(id, -1)}
                >
                  <ArrowUp />
                </SunoIconAction>
                <SunoIconAction
                  label={translate('auto.components.right.sidebar.SunoPanel.moveDown', 'Move down')}
                  disabled={index === queue.length - 1}
                  onClick={() => stream.moveInQueue(id, 1)}
                >
                  <ArrowDown />
                </SunoIconAction>
                <SunoIconAction
                  label={translate(
                    'auto.components.right.sidebar.SunoPanel.removeFromQueue',
                    'Remove from queue'
                  )}
                  onClick={() => stream.removeFromQueue(id)}
                >
                  <X />
                </SunoIconAction>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  )
}
