import type { RefObject } from 'react'
import type { NativeChatComposerHandle } from '../native-chat/composer/native-chat-composer-types'
import { echolComposerFormatEdit, type EcholComposerFormat } from './echol-composer-markdown'

type Composer = RefObject<NativeChatComposerHandle | null>

/** The composer's selection as text, and the text before it on its line. The prompt editor draws
 *  each line as its own paragraph, so a selection across lines reads with blank lines between. */
function composerSelection(
  composer: NativeChatComposerHandle
): { selected: string; before: string } | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || !composer.contains(selection.anchorNode)) {
    return null
  }
  const range = selection.getRangeAt(0)
  const start = range.startContainer
  const line = (start instanceof Element ? start : start.parentElement)?.closest('p')
  const lead = document.createRange()
  if (line) {
    lead.setStart(line, 0)
    lead.setEnd(range.startContainer, range.startOffset)
  }
  return {
    selected: range.toString().replace(/\n\n/g, '\n'),
    before: line ? lead.toString() : ''
  }
}

/** The caret in the composer, put at the end of its text when focus was elsewhere. */
function focusedSelection(composerRef: Composer) {
  const composer = composerRef.current
  if (!composer?.acceptsText()) {
    return null
  }
  const current = composerSelection(composer)
  if (current) {
    return { composer, ...current }
  }
  composer.focus({ caretAtEnd: true })
  const placed = composerSelection(composer)
  return placed ? { composer, ...placed } : null
}

function moveCaretBack(count: number): void {
  const selection = window.getSelection()
  for (let step = 0; step < count; step += 1) {
    selection?.modify('move', 'backward', 'character')
  }
}

/** Writes a formatting button's markdown over the composer's selection. */
export function applyEcholComposerFormat(composerRef: Composer, format: EcholComposerFormat): void {
  const target = focusedSelection(composerRef)
  if (!target) {
    return
  }
  const edit = echolComposerFormatEdit(format, target.selected, target.before === '')
  if (target.composer.insertTypedText(edit.text)) {
    moveCaretBack(edit.caretBack)
  }
}

/** Types text at the caret, spaced from a word right before it when `spaced` (an `@`). */
export function insertEcholComposerText(composerRef: Composer, text: string, spaced = false): void {
  const target = focusedSelection(composerRef)
  if (!target) {
    return
  }
  const gap = spaced && target.before !== '' && !/\s$/.test(target.before) ? ' ' : ''
  target.composer.insertTypedText(`${gap}${text}`)
}
