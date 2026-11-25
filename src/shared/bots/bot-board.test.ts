import { describe, expect, it } from 'vitest'
import {
  botBoardImageNames,
  botHasBoardProjectWorkspace,
  parseBotBoardActions,
  readBotBoardActionMessage,
  withBotBoardImages
} from './bot-board'

describe('bot board', () => {
  it('inlines only pictures named by a bare file name beside the page', () => {
    const html =
      '<img src="frame.jpg"><img alt="x" src=\'../secret.png\'><img src="/etc/a.png">' +
      '<img src="https://example.com/a.png"><img src="notes.txt"><img src="sub/a.png">'
    expect(botBoardImageNames(html)).toEqual(['frame.jpg'])
    expect(withBotBoardImages(html, new Map([['frame.jpg', 'data:image/jpeg;base64,AA']]))).toBe(
      html.replace('"frame.jpg"', '"data:image/jpeg;base64,AA"')
    )
  })

  it('keeps well-formed declared actions and drops the rest', () => {
    const actions = parseBotBoardActions(
      JSON.stringify({
        actions: [
          { name: 'play', label: 'Play', command: ['./odines', '--game', 'jol'], cwd: 'game' },
          { name: 'play', command: ['rm', '-rf', '/'] },
          { name: 'status', message: 'Where are we?' },
          { name: 'shell', command: 'rm -rf /' },
          { name: 'Bad Name', message: 'x' },
          { name: 'both', command: ['a'], message: 'x' },
          { name: 'empty', command: [] }
        ]
      })
    )
    expect(actions).toEqual([
      { name: 'play', label: 'Play', command: ['./odines', '--game', 'jol'], cwd: 'game' },
      { name: 'status', message: 'Where are we?' }
    ])
    expect(parseBotBoardActions('not json')).toEqual([])
  })

  it('reads only an action name from a page message', () => {
    expect(readBotBoardActionMessage({ type: 'orca-board-action', action: 'play' })).toBe('play')
    expect(readBotBoardActionMessage({ type: 'orca-board-action', action: 'rm -rf /' })).toBeNull()
    expect(
      readBotBoardActionMessage({ type: 'orca-board-action', action: { command: ['x'] } })
    ).toBeNull()
    expect(readBotBoardActionMessage({ type: 'other', action: 'play' })).toBeNull()
  })

  it('gives a board to a bot with a workspace of a listed project', () => {
    const lineage = {
      'worktree:repo-odines::/w/jol': {
        childWorkspaceKey: 'worktree:repo-odines::/w/jol',
        parentWorkspaceKey: 'folder:home-a'
      },
      'worktree:repo-other::/w/x': {
        childWorkspaceKey: 'worktree:repo-other::/w/x',
        parentWorkspaceKey: 'folder:home-b'
      }
    }
    const repos = [
      { id: 'repo-odines', displayName: 'OdinES', path: '/src/nes-to-odines' },
      { id: 'repo-other', displayName: 'Other', path: '/src/other' }
    ]
    const gets = (homeKey: string, projects: string[]): boolean =>
      botHasBoardProjectWorkspace({ homeKey, lineage, repos, projects })
    expect(gets('folder:home-a', ['odines'])).toBe(true)
    expect(gets('folder:home-a', ['nes-to-odines'])).toBe(true)
    expect(gets('folder:home-b', ['OdinES'])).toBe(false)
    expect(gets('folder:home-a', [])).toBe(false)
  })
})
