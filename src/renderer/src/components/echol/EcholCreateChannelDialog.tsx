// CONTRACT (owner: data agent).
import React, { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { botErrorText } from '../bots/bot-presentation'
import {
  EcholChannelCreatedError,
  saveEcholChannel,
  useEcholChannelDraft
} from './echol-data-channel-draft'
import { EcholDataChannelFields, useEcholDraftProblemText } from './EcholDataChannelFields'

export function EcholCreateChannelDialog({
  open,
  onOpenChange,
  onCreated,
  initialName
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (channelId: string) => void
  /** Prefills the name, e.g. from the quick switcher's "Create channel" row. */
  initialName?: string
}): React.JSX.Element | null {
  if (!open) {
    return null
  }
  // Mounted only while open, so every opening starts from a blank draft.
  return (
    <EcholCreateChannelForm
      onOpenChange={onOpenChange}
      onCreated={onCreated}
      initialName={initialName}
    />
  )
}

function EcholCreateChannelForm({
  onOpenChange,
  onCreated,
  initialName
}: {
  onOpenChange: (open: boolean) => void
  onCreated: (channelId: string) => void
  initialName?: string
}): React.JSX.Element {
  const t = useTranslate()
  const draft = useEcholChannelDraft(undefined, null, initialName)
  const problemText = useEcholDraftProblemText()
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const create = () => {
    setSubmitted(true)
    if (busy || draft.problem) {
      return
    }
    setBusy(true)
    setError(null)
    saveEcholChannel(draft.plan).then(
      (id) => {
        setBusy(false)
        if (id) {
          onOpenChange(false)
          onCreated(id)
        }
      },
      (failure: unknown) => {
        setBusy(false)
        if (failure instanceof EcholChannelCreatedError) {
          // It exists now: pressing Create again would make a second one.
          toast.error(
            t(
              'echol.data.createdReplyFailed',
              'Channel created, but its reply setting wasn’t saved.'
            ),
            {
              description: botErrorText(failure.reason)
            }
          )
          onOpenChange(false)
          onCreated(failure.createdId)
          return
        }
        setError(botErrorText(failure))
      }
    )
  }
  const footerHint =
    submitted && draft.problem && draft.problem !== 'empty' ? problemText(draft.problem) : null
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !busy) {
          onOpenChange(false)
        }
      }}
    >
      <DialogContent
        size="form"
        busy={busy}
        className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden"
      >
        <DialogHeader>
          <DialogTitle>{t('echol.data.createTitle', 'New channel')}</DialogTitle>
          <DialogDescription>
            {t('echol.data.createDescription', 'Bring bots into a channel to ask them together.')}
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-5 min-h-0 overflow-y-auto px-5 py-1 scrollbar-sleek">
          <EcholDataChannelFields
            draft={draft}
            disabled={busy}
            submitted={submitted}
            autoFocusName
            onSubmit={create}
          />
        </div>
        {error ? <DialogError onRetry={create}>{error}</DialogError> : null}
        <DialogFooter
          className="mt-0 shrink-0"
          start={
            footerHint ? <span className="text-xs text-muted-foreground">{footerHint}</span> : null
          }
        >
          <DialogCancel />
          <Button size="sm" onClick={create} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {busy
              ? t('echol.data.creating', 'Creating…')
              : t('echol.data.create', 'Create channel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
