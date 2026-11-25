// What each bot said to one Echol post, and `orca echol post --wait`'s wait for all of it.
import {
  botGroupTurnReplyText,
  type BotGroupMessage,
  type BotGroupRemoteAsk,
  type BotGroupTurn
} from '../../shared/bots/bot-group'

export type EcholAnswerState = 'working' | 'answered' | 'no-reply' | 'failed' | 'stopped'

export type EcholAnswer = {
  botId: string
  botName: string
  /** The paired computer a remote member answers from. */
  computer?: string
  state: EcholAnswerState
  text: string | null
  error?: string
}

/** A member turn as the CLI says it; `reply` is saved when the turn ends, so its absence is a
 *  running turn. */
export function echolTurnAnswer(turn: BotGroupTurn): EcholAnswer {
  const base = { botId: turn.botId, botName: turn.botName }
  if (turn.error) {
    return { ...base, state: 'failed', text: null, error: turn.error }
  }
  if (turn.revoked) {
    return { ...base, state: 'stopped', text: null }
  }
  if (turn.reply === undefined) {
    return { ...base, state: 'working', text: null }
  }
  const text = botGroupTurnReplyText(turn.reply, turn.answer)
  return { ...base, state: text ? 'answered' : 'no-reply', text }
}

/** A question to a bot on a paired computer; an `unknown` send may still be answered. */
export function echolRemoteAnswer(ask: BotGroupRemoteAsk): EcholAnswer {
  const base = { botId: ask.botId, botName: ask.name, computer: ask.computer }
  if (ask.reply?.kind === 'answer') {
    return { ...base, state: 'answered', text: ask.reply.text }
  }
  if (ask.reply?.kind === 'notice') {
    return { ...base, state: 'no-reply', text: null }
  }
  if (ask.state === 'failed') {
    return { ...base, state: 'failed', text: null, ...(ask.error ? { error: ask.error } : {}) }
  }
  return { ...base, state: ask.stopped ? 'stopped' : 'working', text: null }
}

export function echolMessageAnswers(message: BotGroupMessage): EcholAnswer[] {
  return [
    ...message.turns.map(echolTurnAnswer),
    ...(message.remoteAsks ?? []).map(echolRemoteAnswer)
  ]
}

export type EcholPostOutcome = {
  /** Every turn the post started, hand-offs and peer requests it led to included, in room order. */
  answers: EcholAnswer[]
  done: boolean
}

/** The turns post `postId` started: its own, then those of each line serving it (an @mention's
 *  hand-off, a member's request to another). */
export function echolPostOutcome(
  messages: readonly BotGroupMessage[],
  postId: string
): EcholPostOutcome {
  const answers = messages
    .filter((message) => message.id === postId || message.rootRequestId === postId)
    .sort((left, right) => left.sequence - right.sequence)
    .flatMap(echolMessageAnswers)
  return { answers, done: answers.every((answer) => answer.state !== 'working') }
}

export const ECHOL_WAIT_FIRST_POLL_MS = 500
export const ECHOL_WAIT_MAX_POLL_MS = 4_000
/** A reply is saved before the hand-offs it names are posted: a finished look is read once more. */
export const ECHOL_WAIT_SETTLE_MS = 1_000

export type EcholWaitDeps = {
  /** The room's messages from the post on, replies included. */
  read: () => Promise<readonly BotGroupMessage[]>
  sleep: (ms: number) => Promise<void>
  now: () => number
}

/** Reads until every turn the post started has ended, backing off between reads; the last outcome
 *  either way: `done` is false when `timeoutMs` ran out first. */
export async function waitForEcholAnswers(
  deps: EcholWaitDeps,
  postId: string,
  timeoutMs: number
): Promise<EcholPostOutcome> {
  const deadline = deps.now() + timeoutMs
  let delay = ECHOL_WAIT_FIRST_POLL_MS
  let settledCount: number | null = null
  for (;;) {
    const outcome = echolPostOutcome(await deps.read(), postId)
    if (outcome.done && settledCount === outcome.answers.length) {
      return outcome
    }
    settledCount = outcome.done ? outcome.answers.length : null
    const remaining = deadline - deps.now()
    if (remaining <= 0) {
      return outcome
    }
    await deps.sleep(Math.min(outcome.done ? ECHOL_WAIT_SETTLE_MS : delay, remaining))
    delay = Math.min(Math.round(delay * 1.5), ECHOL_WAIT_MAX_POLL_MS)
  }
}
