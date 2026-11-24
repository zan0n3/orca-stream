import type { Input } from 'electron'
import { describe, expect, it } from 'vitest'
import { nextStreamDeskZoomLevel } from './stream-desk-zoom-keys'

const key = (code: string, overrides: Partial<Input> = {}): Input => ({
  type: 'keyDown',
  key: '',
  code,
  isAutoRepeat: false,
  isComposing: false,
  shift: false,
  control: false,
  alt: true,
  meta: false,
  location: 0,
  modifiers: ['alt'],
  ...overrides
})

describe('nextStreamDeskZoomLevel', () => {
  it('steps with Alt + -/+ and the numpad, and resets with Alt + 0', () => {
    expect(nextStreamDeskZoomLevel(key('Equal'), 1)).toBe(1.5)
    expect(nextStreamDeskZoomLevel(key('Equal', { shift: true }), 1)).toBe(1.5)
    expect(nextStreamDeskZoomLevel(key('NumpadAdd'), 1)).toBe(1.5)
    expect(nextStreamDeskZoomLevel(key('Minus'), 1)).toBe(0.5)
    expect(nextStreamDeskZoomLevel(key('NumpadSubtract'), 1)).toBe(0.5)
    expect(nextStreamDeskZoomLevel(key('Digit0'), 2)).toBe(0)
  })

  it('clamps at the limits', () => {
    expect(nextStreamDeskZoomLevel(key('Equal'), 5)).toBe(5)
    expect(nextStreamDeskZoomLevel(key('Minus'), -3)).toBe(-3)
  })

  it('ignores other keys, key-up and other modifiers', () => {
    expect(nextStreamDeskZoomLevel(key('KeyA'), 0)).toBeNull()
    expect(nextStreamDeskZoomLevel(key('Equal', { type: 'keyUp' }), 0)).toBeNull()
    expect(nextStreamDeskZoomLevel(key('Equal', { alt: false }), 0)).toBeNull()
    expect(nextStreamDeskZoomLevel(key('Equal', { control: true }), 0)).toBeNull()
  })
})
