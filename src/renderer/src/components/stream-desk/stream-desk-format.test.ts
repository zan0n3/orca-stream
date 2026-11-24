import { describe, expect, it } from 'vitest'
import { formatBitrate, formatElapsed, formatPercent, formatTimecode } from './stream-desk-format'

describe('stream desk formatting', () => {
  it('shows minutes and seconds under an hour, hours and minutes after', () => {
    expect(formatElapsed(0, 249_000)).toBe('4m 09s')
    expect(formatElapsed(0, 3_900_000)).toBe('1h 05m')
    expect(formatElapsed(10_000, 0)).toBe('0m 00s')
  })

  it('trims OBS timecode milliseconds', () => {
    expect(formatTimecode('00:45:13.866')).toBe('00:45:13')
    expect(formatTimecode(null)).toBe('–')
  })

  it('formats bitrate and drop rates', () => {
    expect(formatBitrate(null)).toBe('–')
    expect(formatBitrate(850)).toBe('850 kb/s')
    expect(formatBitrate(6120)).toBe('6.1 Mb/s')
    expect(formatPercent(3, 1000)).toBe('0.3%')
    expect(formatPercent(0, 0)).toBe('0%')
  })
})
