import React, { useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { translate } from '@/i18n/i18n'
import type { TwitchModContextValue } from './twitch-mod-context'

// Why: Twitch rejects blocked terms shorter than two characters.
const MIN_TERM_LENGTH = 2

/** Lists the channel's blocked terms and adds or removes them. Re-key it per open to reset the field. */
export function TwitchBlockedTermsDialog({
  mod,
  prefill,
  onOpenChange
}: {
  mod: TwitchModContextValue
  /** Null while closed; the starting text of the add field while open. */
  prefill: string | null
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const [text, setText] = useState(prefill ?? '')
  const terms = mod.state?.blockedTerms ?? null

  const term = text.trim()
  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (
      term.length >= MIN_TERM_LENGTH &&
      (await mod.run({ type: 'add-blocked-term', text: term }))
    ) {
      setText('')
    }
  }

  return (
    <Dialog open={prefill !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {translate('auto.components.streamDesk.mod.blockedTerms', 'Blocked terms')}
          </DialogTitle>
          <DialogDescription>
            {translate(
              'auto.components.streamDesk.mod.blockedTermsHint',
              'Twitch holds back chat messages that contain these words or phrases.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form className="flex gap-2" onSubmit={(event) => void submit(event)}>
          <Input
            autoFocus
            value={text}
            maxLength={500}
            onChange={(event) => setText(event.target.value)}
            aria-label={translate('auto.components.streamDesk.mod.termLabel', 'Word or phrase')}
            placeholder={translate('auto.components.streamDesk.mod.termLabel', 'Word or phrase')}
          />
          <Button type="submit" disabled={mod.busy || term.length < MIN_TERM_LENGTH}>
            {translate('auto.components.streamDesk.mod.block', 'Block')}
          </Button>
        </form>
        <ul className="scrollbar-sleek max-h-64 space-y-0.5 overflow-y-auto text-sm">
          {terms === null ? (
            <li className="text-xs text-muted-foreground">
              {translate(
                'auto.components.streamDesk.mod.termsUnavailable',
                'Twitch did not share the blocked terms list.'
              )}
            </li>
          ) : terms.length === 0 ? (
            <li className="text-xs text-muted-foreground">
              {translate('auto.components.streamDesk.mod.noTerms', 'No blocked terms yet.')}
            </li>
          ) : (
            terms.map((blocked) => (
              <li
                key={blocked.id}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-accent"
              >
                <span className="min-w-0 break-words">{blocked.text}</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      disabled={mod.busy}
                      aria-label={translate('auto.components.streamDesk.mod.unblock', 'Unblock')}
                      onClick={() => void mod.run({ type: 'remove-blocked-term', id: blocked.id })}
                    >
                      <X />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={4}>
                    {translate('auto.components.streamDesk.mod.unblock', 'Unblock')}
                  </TooltipContent>
                </Tooltip>
              </li>
            ))
          )}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
