import { describe, expect, it } from 'vitest'
import { echolMessageThreadTitle } from './echol-message-thread-title'

describe('echolMessageThreadTitle', () => {
  it('takes the first words as plain text', () => {
    expect(
      echolMessageThreadTitle('The nightly failed in `pnpm test`: **2 suites** timed out today.')
    ).toBe('The nightly failed in pnpm test: 2 suites…')
    expect(echolMessageThreadTitle('- see [the log](https://x.test/log)')).toBe('see the log')
    expect(echolMessageThreadTitle('```\nonly code\n```')).toBeNull()
  })
})
