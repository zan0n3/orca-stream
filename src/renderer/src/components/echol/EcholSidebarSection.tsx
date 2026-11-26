import React, { useId } from 'react'
import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** A Slack-style folding section: caret and title on the left, an add button on hover. The caller
 *  picks the rows, since a folded section still lists what needs the owner, as Slack's does. */
export function EcholSidebarSection({
  title,
  folded,
  onToggle,
  addLabel,
  onAdd,
  children
}: {
  title: string
  folded: boolean
  onToggle: () => void
  addLabel: string
  onAdd: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const headingId = useId()
  const listId = useId()
  const Caret = folded ? ChevronRight : ChevronDown
  return (
    <section aria-labelledby={headingId} className="group/section pt-3">
      <div className="flex h-7 items-center gap-0.5 pr-1">
        <h2 id={headingId} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={!folded}
            aria-controls={listId}
            onClick={onToggle}
            className="flex w-full min-w-0 items-center gap-1 rounded-md px-1.5 py-1 text-left text-[13px] font-medium text-worktree-sidebar-foreground/70 outline-none transition-colors hover:bg-worktree-sidebar-foreground/8 hover:text-worktree-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Caret
              className="size-3.5 shrink-0 opacity-60 transition-opacity group-hover/section:opacity-100"
              aria-hidden
            />
            <span className="truncate">{title}</span>
          </button>
        </h2>
        {/* Shown on hover or focus, as Slack's is; the wrapper fades since Button owns its own look. */}
        <span className="flex opacity-0 transition-opacity group-focus-within/section:opacity-100 group-hover/section:opacity-100">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={addLabel}
                onClick={onAdd}
              >
                <Plus className="size-3.5" aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {addLabel}
            </TooltipContent>
          </Tooltip>
        </span>
      </div>
      <ul id={listId} className="flex flex-col gap-px">
        {children}
      </ul>
    </section>
  )
}
