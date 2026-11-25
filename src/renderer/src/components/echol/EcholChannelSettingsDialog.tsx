// CONTRACT (owner: data agent). Rename, topic, reply mode, members, leave/delete.
// @protected-copy scope=file
import React, { useId, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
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
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { deleteBotGroup } from '@/lib/bot-group-catalog'
import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'
import { botErrorText } from '../bots/bot-presentation'
import { saveEcholChannel, useEcholChannelDraft } from './echol-data-channel-draft'
import { EcholDataChannelFields, useEcholDraftProblemText } from './EcholDataChannelFields'
import { forgetEcholChannel, updateEcholChannelMeta, useEcholChannel } from './use-echol-channels'

export function EcholChannelSettingsDialog({
  channelId,
  open,
  onOpenChange
}: {
  channelId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element | null {
  const channel = useEcholChannel(open ? channelId : null)
  if (!open || !channel) {
    return null
  }
  // Keyed by channel so a fresh draft starts from each channel's saved state.
  return <EcholChannelSettingsForm key={channel.id} channel={channel} onOpenChange={onOpenChange} />
}

/** Deletes the channel's group through the bots' own path, then its Echol settings. */
async function deleteEcholChannel(channel: EcholChannelSummary): Promise<string | null> {
  try {
    await deleteBotGroup(channel.group)
    forgetEcholChannel(channel.id)
    return null
  } catch (error) {
    return botErrorText(error)
  }
}

function EcholChannelSettingsForm({
  channel,
  onOpenChange
}: {
  channel: EcholChannelSummary
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const confirm = useConfirmationDialog()
  const draft = useEcholChannelDraft(channel.group, channel.topic)
  const problemText = useEcholDraftProblemText()
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const close = () => onOpenChange(false)
  const save = () => {
    setSubmitted(true)
    if (busy || draft.problem) {
      return
    }
    setBusy(true)
    setError(null)
    saveEcholChannel(draft.plan).then(
      () => {
        setBusy(false)
        close()
      },
      (failure: unknown) => {
        setBusy(false)
        setError(botErrorText(failure))
      }
    )
  }
  const remove = async () => {
    const confirmed = await confirm({
      title: t('echol.data.deleteTitle', 'Delete #{{name}}?', { name: channel.name }),
      description: t('echol.data.deleteDescription', 'Its bots are not deleted.'),
      confirmLabel: t('echol.data.deleteConfirm', 'Delete channel'),
      confirmVariant: 'destructive'
    })
    if (!confirmed) {
      return
    }
    setBusy(true)
    const failure = await deleteEcholChannel(channel)
    setBusy(false)
    if (failure) {
      toast.error(failure)
      return
    }
    close()
  }
  const footerHint =
    submitted && draft.problem && draft.problem !== 'empty' ? problemText(draft.problem) : null
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !busy) {
          close()
        }
      }}
    >
      <DialogContent
        size="form"
        busy={busy}
        className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden"
      >
        <DialogHeader>
          <DialogTitle>{t('echol.data.settingsTitle', 'Channel settings')}</DialogTitle>
          <DialogDescription>#{channel.name}</DialogDescription>
        </DialogHeader>
        <div className="-mx-5 min-h-0 overflow-y-auto px-5 py-1 scrollbar-sleek">
          <div className="grid gap-4">
            <EcholDataChannelFields
              draft={draft}
              disabled={busy}
              submitted={submitted}
              onSubmit={save}
            />
            <div className="grid gap-2 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor={`${ids}-star`} variant="dialog">
                  {t('echol.data.star', 'Star this channel')}
                </Label>
                <Switch
                  id={`${ids}-star`}
                  checked={channel.starred}
                  onCheckedChange={(starred) => updateEcholChannelMeta(channel.id, { starred })}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor={`${ids}-mute`} variant="dialog">
                  {t('echol.data.mute', 'Mute this channel')}
                </Label>
                <Switch
                  id={`${ids}-mute`}
                  checked={channel.muted}
                  onCheckedChange={(muted) => updateEcholChannelMeta(channel.id, { muted })}
                />
              </div>
            </div>
          </div>
        </div>
        {error ? <DialogError onRetry={save}>{error}</DialogError> : null}
        <DialogFooter
          className="mt-0 shrink-0"
          start={
            <Button
              variant="ghost-destructive"
              size="sm"
              disabled={busy}
              onClick={() => void remove()}
            >
              {t('echol.data.delete', 'Delete channel')}
            </Button>
          }
        >
          {footerHint ? (
            <span className="mr-auto text-xs text-muted-foreground">{footerHint}</span>
          ) : null}
          <DialogCancel />
          <Button size="sm" onClick={save} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {busy ? t('echol.data.saving', 'Saving…') : t('echol.data.save', 'Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
