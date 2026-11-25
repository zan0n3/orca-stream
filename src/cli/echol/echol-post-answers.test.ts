import { describe, expect, it } from 'vitest'
import type { BotGroupMessage, BotGroupTurn } from '../../shared/bots/bot-group'
import { waitForEcholAnswers } from './echol-post-answers'

const turn = (botName: string, fields: Partial<BotGroupTurn> = {}): BotGroupTurn => ({
  operationId: `op-${botName}`,
  botId: `id-${botName}`,
  botName,
  avatar: null,
  agent: 'claude',
  sessionId: `bot-group-member-${botName}`,
  ...fields
})

const message = (
  id: string,
  sequence: number,
  turns: BotGroupTurn[],
  fields: Partial<BotGroupMessage> = {}
): BotGroupMessage => ({
  id,
  groupId: 'g',
  sequence,
  author: { kind: 'owner' },
  text: id,
  createdAt: 0,
  turns,
  ...fields
})

/** Serves each read the next room state, the last one for good, on a clock sleeps advance. */
function room(states: BotGroupMessage[][]) {
  let clock = 0
  let reads = 0
  return {
    read: async () => states[Math.min(reads++, states.length - 1)],
    sleep: async (ms: number) => {
      clock += ms
    },
    now: () => clock,
    reads: () => reads
  }
}

describe('orca echol post --wait', () => {
  it('waits for the post’s turns and the hand-offs they start, then prints each answer', async () => {
    const other = message('other', 1, [turn('Zed')])
    const handOff = message('handoff', 3, [turn('Bob', { reply: 'Bob here' })], {
      author: { kind: 'bot', id: 'id-Ada', name: 'Ada' },
      rootRequestId: 'post',
      mentioned: true
    })
    const deps = room([
      [other, message('post', 2, [turn('Ada')])],
      // Ada's reply is saved before the hand-off it names is posted.
      [other, message('post', 2, [turn('Ada', { reply: 'ask @Bob' })])],
      [
        other,
        message('post', 2, [turn('Ada', { reply: 'ask @Bob' })]),
        { ...handOff, turns: [turn('Bob')] }
      ],
      [other, message('post', 2, [turn('Ada', { reply: 'ask @Bob' })]), handOff]
    ])
    const outcome = await waitForEcholAnswers(deps, 'post', 60_000)
    expect(outcome.done).toBe(true)
    expect(outcome.answers.map(({ botName, state, text }) => [botName, state, text])).toEqual([
      ['Ada', 'answered', 'ask @Bob'],
      ['Bob', 'answered', 'Bob here']
    ])
  })

  it('counts failed, stopped and silent turns as finished, and a running one past the deadline as not', async () => {
    const ended = room([
      [
        message('post', 1, [
          turn('A', { error: 'boom' }),
          turn('B', { revoked: true }),
          turn('C', { reply: null })
        ])
      ]
    ])
    const outcome = await waitForEcholAnswers(ended, 'post', 60_000)
    expect(outcome.answers.map((answer) => answer.state)).toEqual(['failed', 'stopped', 'no-reply'])
    expect(outcome.done).toBe(true)

    const running = room([[message('post', 1, [turn('A', { reply: 'hi' }), turn('B')])]])
    const late = await waitForEcholAnswers(running, 'post', 10_000)
    expect(late.done).toBe(false)
    expect(running.now()).toBe(10_000)
    expect(late.answers.find((answer) => answer.botName === 'B')?.state).toBe('working')
  })
})
