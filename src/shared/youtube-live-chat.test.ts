import { describe, expect, it } from 'vitest'
import {
  cleanYouTubeChatText,
  isYouTubePopoutChatUrl,
  parseYouTubeChannelLivePage,
  parseYouTubeVideoId,
  reconcileYouTubeChatMessages,
  sanitizeYouTubeChatScrape,
  type ScrapedYouTubeChatMessage,
  type YouTubeChatMessage
} from './youtube-live-chat'

const VIDEO = 'dQw4w9WgXcQ'

describe('parseYouTubeVideoId', () => {
  it.each([
    [VIDEO, VIDEO],
    [` ${VIDEO} `, VIDEO],
    [`https://www.youtube.com/watch?v=${VIDEO}&t=3`, VIDEO],
    [`youtube.com/watch?v=${VIDEO}`, VIDEO],
    [`https://youtu.be/${VIDEO}?si=x`, VIDEO],
    [`https://www.youtube.com/live/${VIDEO}`, VIDEO],
    [`https://m.youtube.com/embed/${VIDEO}`, VIDEO],
    [`https://www.youtube.com/live_chat?is_popout=1&v=${VIDEO}`, VIDEO],
    [`https://studio.youtube.com/video/${VIDEO}/livestreaming`, VIDEO]
  ])('reads %s', (input, expected) => {
    expect(parseYouTubeVideoId(input)).toBe(expected)
  })

  it.each([
    '',
    'short',
    `https://evil.example/watch?v=${VIDEO}`,
    `javascript:alert(1)//${VIDEO}`,
    'https://www.youtube.com/watch?v=tooshort',
    42
  ])('rejects %s', (input) => {
    expect(parseYouTubeVideoId(input)).toBeNull()
  })
})

describe('parseYouTubeChannelLivePage', () => {
  const page = (canonical: string, extra = ''): string =>
    `<html><head><link rel="canonical" href="${canonical}"></head><script>var ytInitialPlayerResponse = {${extra}}</script></html>`

  it('finds a live broadcast', () => {
    const html = page(
      `https://www.youtube.com/watch?v=${VIDEO}`,
      `"videoDetails":{"videoId":"${VIDEO}","isLive":true},"liveBroadcastDetails":{"isLiveNow":true}`
    )
    expect(parseYouTubeChannelLivePage(html)).toEqual({ state: 'live', videoId: VIDEO })
  })

  it('finds a scheduled broadcast', () => {
    const html = page(
      `https://www.youtube.com/watch?v=${VIDEO}`,
      `"isUpcoming":true,"isLiveContent":true`
    )
    expect(parseYouTubeChannelLivePage(html)).toEqual({ state: 'upcoming', videoId: VIDEO })
  })

  it('reports offline for the channel page or a finished broadcast', () => {
    expect(
      parseYouTubeChannelLivePage(page('https://www.youtube.com/channel/UCEfDpoGbROPeTa5oRBMd7dw'))
    ).toEqual({ state: 'offline' })
    expect(
      parseYouTubeChannelLivePage(
        page(`https://www.youtube.com/watch?v=${VIDEO}`, '"isLiveContent":true')
      )
    ).toEqual({ state: 'offline' })
    expect(parseYouTubeChannelLivePage('')).toEqual({ state: 'offline' })
  })

  it('ignores watch links that are not the canonical link', () => {
    const html = `<link rel="alternate" href="https://www.youtube.com/watch?v=${VIDEO}"><link rel="canonical" href="https://www.youtube.com/channel/UCEfDpoGbROPeTa5oRBMd7dw"> "isLive":true`
    expect(parseYouTubeChannelLivePage(html)).toEqual({ state: 'offline' })
  })
})

describe('isYouTubePopoutChatUrl', () => {
  it('allows only the popout chat pages', () => {
    expect(isYouTubePopoutChatUrl(`https://www.youtube.com/live_chat?is_popout=1&v=${VIDEO}`)).toBe(
      true
    )
    expect(isYouTubePopoutChatUrl(`https://www.youtube.com/watch?v=${VIDEO}`)).toBe(false)
    expect(isYouTubePopoutChatUrl('http://www.youtube.com/live_chat')).toBe(false)
    expect(isYouTubePopoutChatUrl('https://accounts.google.com/live_chat')).toBe(false)
  })
})

describe('sanitizeYouTubeChatScrape', () => {
  it('cleans names and text and drops malformed rows', () => {
    const result = sanitizeYouTubeChatScrape({
      chatPresent: true,
      canSend: true,
      notice: '',
      messages: [
        { id: 'Ch1', author: ' ‮evil\u0007 ', text: 'hi\n<b>there</b>', authorType: 'moderator' },
        { id: 'Ch1', author: 'dup', text: 'dup' },
        { id: 'bad id <script>', author: 'x', text: 'y' },
        { id: 'Ch2', author: '', text: 'no author' },
        { id: 'Ch3', author: 'payer', text: '', paidAmount: '€5.00', authorType: 'superuser' },
        'not an object',
        null
      ]
    })
    expect(result.page).toEqual({ chatPresent: true, canSend: true, notice: null })
    expect(result.messages).toEqual([
      {
        id: 'Ch1',
        author: 'evil',
        text: 'hi <b>there</b>',
        authorType: 'moderator',
        deleted: false,
        paidAmount: null
      },
      {
        id: 'Ch3',
        author: 'payer',
        text: '',
        authorType: 'viewer',
        deleted: false,
        paidAmount: '€5.00'
      }
    ])
  })

  it('treats junk as an empty page', () => {
    expect(sanitizeYouTubeChatScrape('nope')).toEqual({
      page: { chatPresent: false, canSend: false, notice: null },
      messages: []
    })
  })

  it('clamps long text', () => {
    expect(cleanYouTubeChatText('a'.repeat(900), 500)).toHaveLength(500)
  })
})

describe('reconcileYouTubeChatMessages', () => {
  const scraped = (id: string, deleted = false): ScrapedYouTubeChatMessage => ({
    id,
    author: `user-${id}`,
    text: `text-${id}`,
    authorType: 'viewer',
    deleted,
    paidAmount: null
  })
  const kept = (id: string, sentAt = 1): YouTubeChatMessage => ({
    id,
    author: `user-${id}`,
    text: `text-${id}`,
    authorType: 'viewer',
    paidAmount: null,
    sentAt
  })

  it('appends new messages with the time they were first seen', () => {
    const result = reconcileYouTubeChatMessages([kept('a')], [scraped('a'), scraped('b')], 50, 10)
    expect(result.changed).toBe(true)
    expect(result.messages.map((m) => [m.id, m.sentAt])).toEqual([
      ['a', 1],
      ['b', 50]
    ])
  })

  it('keeps messages that scrolled off the page', () => {
    const previous = [kept('a'), kept('b'), kept('c')]
    const result = reconcileYouTubeChatMessages(previous, [scraped('b'), scraped('c')], 50, 10)
    expect(result.changed).toBe(false)
    expect(result.messages.map((m) => m.id)).toEqual(['a', 'b', 'c'])
  })

  it('drops messages a moderator removed or marked deleted', () => {
    const previous = [kept('a'), kept('b'), kept('c'), kept('d')]
    const result = reconcileYouTubeChatMessages(
      previous,
      [scraped('b'), scraped('c', true), scraped('e', true)],
      50,
      10
    )
    expect(result.messages.map((m) => m.id)).toEqual(['a', 'b'])
  })

  it('keeps only the newest messages', () => {
    const result = reconcileYouTubeChatMessages(
      [],
      [scraped('a'), scraped('b'), scraped('c')],
      5,
      2
    )
    expect(result.messages.map((m) => m.id)).toEqual(['b', 'c'])
  })
})
