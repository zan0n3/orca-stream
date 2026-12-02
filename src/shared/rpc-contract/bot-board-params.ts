import { z } from 'zod'
import { requiredString } from './rpc-param-primitives'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const BotBoardRead = lazyZodSchema(() =>
  z.object({
    botId: requiredString('Missing bot id'),
    /** The revision the client shows; a match answers `unchanged` without the page. */
    knownRevision: z
      .string()
      .regex(/^[0-9a-f]{16,64}$/)
      .optional()
  })
)

export const BotBoardAct = lazyZodSchema(() =>
  z.object({
    botId: requiredString('Missing bot id'),
    /** An action the bot declared; the page can name one, never supply its command. */
    action: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,31}$/),
    /** The owner's approval of the command a `needs-approval` answer showed. */
    approval: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional()
  })
)
