import { describe, expect, it } from 'vitest'
import { normalizeEcholOwner } from './echol-owner-settings-sanitization'

const PNG = 'data:image/png;base64,iVBORw0KGgo='

describe('normalizeEcholOwner', () => {
  it('keeps a trimmed, capped name and only small png/jpeg/webp/gif data URLs', () => {
    expect(normalizeEcholOwner({ name: `  ${'n'.repeat(80)}  `, avatar: PNG })).toEqual({
      name: 'n'.repeat(60),
      avatar: PNG
    })
    expect(normalizeEcholOwner({ name: '   ', avatar: 'data:image/jpeg;base64,/9j/4AAQ' })).toEqual(
      { avatar: 'data:image/jpeg;base64,/9j/4AAQ' }
    )
    expect(normalizeEcholOwner({ avatar: 'data:image/gif;base64,R0lGODlh' })).toEqual({
      avatar: 'data:image/gif;base64,R0lGODlh'
    })
    for (const avatar of [
      'data:image/svg+xml;base64,PHN2Zz4=',
      'https://example.com/me.png',
      'file:///etc/passwd',
      `${PNG}"><script>`,
      `data:image/webp;base64,${'A'.repeat(400 * 1024)}`,
      42
    ]) {
      expect(normalizeEcholOwner({ name: 'Ada', avatar })).toEqual({ name: 'Ada' })
    }
  })

  it('drops anything that is not a plain object', () => {
    expect(normalizeEcholOwner('Ada')).toEqual({})
    expect(normalizeEcholOwner([{ name: 'Ada' }])).toEqual({})
    expect(normalizeEcholOwner(null)).toEqual({})
    expect(normalizeEcholOwner({ name: 7, extra: 'drop me' })).toEqual({})
  })
})
