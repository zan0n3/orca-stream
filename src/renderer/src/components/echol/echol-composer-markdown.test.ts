import { describe, expect, it } from 'vitest'
import { echolComposerFormatEdit } from './echol-composer-markdown'

describe('echolComposerFormatEdit', () => {
  it('wraps a selection, or leaves the caret between empty markers', () => {
    expect(echolComposerFormatEdit('bold', 'ship it', false)).toEqual({
      text: '**ship it**',
      caretBack: 0
    })
    expect(echolComposerFormatEdit('strikethrough', '', false)).toEqual({
      text: '~~~~',
      caretBack: 2
    })
    expect(echolComposerFormatEdit('link', 'docs', false)).toEqual({
      text: '[docs]()',
      caretBack: 1
    })
  })

  it('starts block formats on their own line and bullets every selected line once', () => {
    expect(echolComposerFormatEdit('bulletList', 'one\n- two\n\nthree', false).text).toBe(
      '\n- one\n- two\n- three'
    )
    expect(echolComposerFormatEdit('codeBlock', '', true)).toEqual({
      text: '```\n\n```',
      caretBack: 4
    })
  })
})
