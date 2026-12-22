import { useMemo, type RefObject } from 'react'
import { cn } from '@/lib/class-names'
import { NativeChatComposer } from '../native-chat/composer/NativeChatComposer'
import type {
  NativeChatComposerHandle,
  NativeChatComposerProps,
  NativeChatComposerRoom
} from '../native-chat/composer/native-chat-composer-types'
import { EcholComposerFormatBar, EcholComposerInsertButtons } from './EcholComposerToolbar'

/** The chat composer in Slack's box: a formatting row joined to the top of the message box, and
 *  emoji and @ buttons beside its replies picker. The composer itself is the chat's own. */
export function EcholComposer({
  composerRef,
  room,
  ...props
}: Omit<NativeChatComposerProps, 'room'> & {
  composerRef: RefObject<NativeChatComposerHandle | null>
  room: NativeChatComposerRoom | undefined
}): React.JSX.Element {
  const baseReplies = room?.replies
  const withButtons = useMemo<NativeChatComposerRoom | undefined>(
    () =>
      room && {
        ...room,
        replies: {
          label: (draft) => baseReplies?.label(draft) ?? '',
          render: (label) => (
            <>
              <EcholComposerInsertButtons composerRef={composerRef} />
              {baseReplies?.render(label)}
            </>
          )
        }
      },
    [room, baseReplies, composerRef]
  )
  return (
    <div
      data-echol-composer
      className={cn(
        'shrink-0 bg-chat-pane px-5 pt-2',
        // The chat's own gutter and box top give way to this row, so the two read as one box.
        '[&_.native-chat-composer-gutter]:px-0! [&_.native-chat-composer-gutter]:pt-0!',
        '[&_.native-chat-composer-card]:rounded-t-none [&_.native-chat-composer-card]:border-t-0'
      )}
    >
      <EcholComposerFormatBar composerRef={composerRef} />
      <NativeChatComposer ref={composerRef} room={withButtons} {...props} />
    </div>
  )
}
