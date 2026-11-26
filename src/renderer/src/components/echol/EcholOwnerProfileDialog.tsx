// Edit the owner's display name and picture on their Echol messages.
import React, { useId, useRef, useState } from 'react'
import { ImageUp, Loader2, Trash2 } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { BotAvatarTile } from '../bots/BotAvatar'
import { botInitial } from '../../../../shared/bots/bot-avatar-fallback'
import { ECHOL_OWNER_AVATAR_ACCEPT, echolOwnerAvatarDataUrl } from './echol-owner-avatar'
import { saveEcholOwnerProfile, useEcholOwnerProfile } from './echol-owner'

const NAME_MAX_LENGTH = 60

export function EcholOwnerProfileDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element | null {
  if (!open) {
    return null
  }
  // Mounted only while open, so each opening starts from the saved profile.
  return <EcholOwnerProfileForm onOpenChange={onOpenChange} />
}

function EcholOwnerProfileForm({
  onOpenChange
}: {
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const saved = useEcholOwnerProfile()
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(saved?.name ?? '')
  const [avatar, setAvatar] = useState<string | null>(saved?.avatar ?? null)
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fallbackName = t('echol.owner.defaultName', 'You')

  const take = (file: File) => {
    setReading(true)
    setError(null)
    echolOwnerAvatarDataUrl(file).then(
      (url) => {
        setReading(false)
        setAvatar(url)
      },
      () => {
        setReading(false)
        setError(
          t('echol.owner.pictureUnreadable', 'That picture could not be used. Try a PNG or JPEG.')
        )
      }
    )
  }
  const save = () => {
    if (busy || reading) {
      return
    }
    setBusy(true)
    setError(null)
    saveEcholOwnerProfile({ name, avatar: avatar ?? undefined }).then(
      () => {
        setBusy(false)
        onOpenChange(false)
      },
      () => {
        setBusy(false)
        setError(t('echol.owner.saveFailed', 'Your profile was not saved.'))
      }
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !busy) {
          onOpenChange(false)
        }
      }}
    >
      <DialogContent size="form" busy={busy}>
        <DialogHeader>
          <DialogTitle>{t('echol.owner.title', 'Your profile')}</DialogTitle>
          <DialogDescription>
            {t('echol.owner.description', 'How your messages look in Echol channels.')}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <div className="flex items-center gap-4">
            <BotAvatarTile
              src={avatar}
              fallback={botInitial(name.trim() || fallbackName)}
              className="size-20 text-2xl"
            />
            <div className="flex flex-col items-start gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || reading}
                onClick={() => fileRef.current?.click()}
              >
                {reading ? <Loader2 className="size-4 animate-spin" /> : <ImageUp />}
                {t('echol.owner.upload', 'Upload picture…')}
              </Button>
              {avatar ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy || reading}
                  onClick={() => setAvatar(null)}
                >
                  <Trash2 />
                  {t('echol.owner.remove', 'Remove picture')}
                </Button>
              ) : null}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept={ECHOL_OWNER_AVATAR_ACCEPT}
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) {
                  take(file)
                }
              }}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${ids}-name`} variant="dialog">
              {t('echol.owner.nameLabel', 'Display name')}
            </Label>
            <Input
              id={`${ids}-name`}
              value={name}
              maxLength={NAME_MAX_LENGTH}
              placeholder={fallbackName}
              disabled={busy}
              autoFocus
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        </form>
        {error ? <DialogError>{error}</DialogError> : null}
        <DialogFooter>
          <DialogCancel />
          <Button size="sm" onClick={save} disabled={busy || reading}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {t('echol.owner.save', 'Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
