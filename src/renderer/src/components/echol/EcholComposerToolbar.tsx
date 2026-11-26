import { useState, type ReactNode, type RefObject } from 'react'
import {
  AtSign,
  Bold,
  Code,
  Italic,
  Link,
  List,
  SmilePlus,
  SquareCode,
  Strikethrough
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { NativeChatComposerHandle } from '../native-chat/composer/native-chat-composer-types'
import type { EcholComposerFormat } from './echol-composer-markdown'
import { applyEcholComposerFormat, insertEcholComposerText } from './echol-composer-selection'

type Composer = RefObject<NativeChatComposerHandle | null>

const COMMON_EMOJI = [
  '😀',
  '😂',
  '😊',
  '😉',
  '😍',
  '🤔',
  '😅',
  '😎',
  '😢',
  '😮',
  '🙏',
  '👏',
  '🙌',
  '💪',
  '👀',
  '🔥',
  '👍',
  '👎',
  '👌',
  '✌️',
  '🤝',
  '👋',
  '❤️',
  '💯',
  '✅',
  '❌',
  '⚠️',
  '🎉',
  '🚀',
  '✨',
  '💡',
  '🐛'
]

function ComposerIconButton({
  label,
  size = 'icon-xs',
  onPress,
  children
}: {
  label: string
  /** The bottom bar's size, beside its + button; the format row's is smaller. */
  size?: 'icon-xs' | 'icon-sm'
  onPress: () => void
  children: ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size={size}
          aria-label={label}
          // A press keeps the editor's selection, which the button formats.
          onMouseDown={(event) => event.preventDefault()}
          onClick={onPress}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/** Slack's formatting row over the message box: each button writes markdown around the selection. */
export function EcholComposerFormatBar({ composerRef }: { composerRef: Composer }) {
  const t = useTranslate()
  const button = (format: EcholComposerFormat, label: string, icon: ReactNode) => (
    <ComposerIconButton label={label} onPress={() => applyEcholComposerFormat(composerRef, format)}>
      {icon}
    </ComposerIconButton>
  )
  return (
    <div
      role="toolbar"
      aria-label={t('echol.composer.formatting', 'Formatting')}
      className="flex items-center gap-0.5 rounded-t-xl border border-b-0 border-chat-composer-border bg-chat-composer-surface px-1.5 pt-1.5"
    >
      {button('bold', t('echol.composer.bold', 'Bold'), <Bold />)}
      {button('italic', t('echol.composer.italic', 'Italic'), <Italic />)}
      {button(
        'strikethrough',
        t('echol.composer.strikethrough', 'Strikethrough'),
        <Strikethrough />
      )}
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      {button('link', t('echol.composer.link', 'Link'), <Link />)}
      {button('bulletList', t('echol.composer.bulletList', 'Bulleted list'), <List />)}
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      {button('inlineCode', t('echol.composer.inlineCode', 'Code'), <Code />)}
      {button('codeBlock', t('echol.composer.codeBlock', 'Code block'), <SquareCode />)}
    </div>
  )
}

/** The emoji and @ buttons the composer's bottom bar gains, beside its replies picker. */
export function EcholComposerInsertButtons({ composerRef }: { composerRef: Composer }) {
  const t = useTranslate()
  const emojiLabel = t('echol.composer.emoji', 'Emoji')
  const [emojiOpen, setEmojiOpen] = useState(false)
  return (
    <>
      <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={emojiLabel}
                className="pointer-coarse:size-11"
              >
                <SmilePlus className="size-4" />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {emojiLabel}
          </TooltipContent>
        </Tooltip>
        <PopoverContent
          side="top"
          align="start"
          className="w-auto"
          // The editor takes focus back, where the emoji went.
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <div className="grid grid-cols-8 gap-0.5">
            {COMMON_EMOJI.map((emoji) => (
              <Button
                key={emoji}
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={emoji}
                onClick={() => {
                  setEmojiOpen(false)
                  composerRef.current?.insertTypedText(emoji)
                }}
              >
                <span className="text-base">{emoji}</span>
              </Button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <ComposerIconButton
        label={t('echol.composer.mention', 'Mention a bot')}
        size="icon-sm"
        onPress={() => insertEcholComposerText(composerRef, '@', true)}
      >
        <AtSign className="size-4" />
      </ComposerIconButton>
    </>
  )
}
