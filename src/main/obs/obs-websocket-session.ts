import { createHash, randomUUID } from 'node:crypto'
import WebSocket from 'ws'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { isPayloadRecord } from '../../shared/stream-payload-fields'

const CONNECT_TIMEOUT_MS = 5_000
const REQUEST_TIMEOUT_MS = 5_000

const helloSchema = lazyZodSchema(() =>
  z.object({
    op: z.literal(0),
    d: z.object({
      authentication: z.object({ challenge: z.string(), salt: z.string() }).optional()
    })
  })
)

function asRecord(value: unknown): Record<string, unknown> | null {
  return isPayloadRecord(value) && !Array.isArray(value) ? value : null
}

/** obs-websocket v5 auth string: base64(sha256(base64(sha256(password + salt)) + challenge)). */
export function obsAuthString(password: string, salt: string, challenge: string): string {
  const secret = createHash('sha256')
    .update(password + salt)
    .digest('base64')
  return createHash('sha256')
    .update(secret + challenge)
    .digest('base64')
}

export class ObsRequestError extends Error {
  constructor(
    message: string,
    readonly code: number
  ) {
    super(message)
  }
}

export type ObsSession = {
  request: (
    requestType: string,
    requestData?: Record<string, unknown>
  ) => Promise<Record<string, unknown>>
  close: () => void
}

export type ObsSessionOptions = {
  /** obs-websocket EventSubscription bitmask; 0 (default) receives no events. */
  eventSubscriptions?: number
  onEvent?: (eventType: string, eventData: Record<string, unknown>) => void
  /** Called once if the socket closes after the session was identified. */
  onClose?: () => void
}

/** Opens an identified obs-websocket v5 session; callers close it when done. */
export function openObsSession(
  url: string,
  password: string | null,
  options: ObsSessionOptions = {}
): Promise<ObsSession> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { handshakeTimeout: CONNECT_TIMEOUT_MS })
    const pending = new Map<
      string,
      { resolve: (data: Record<string, unknown>) => void; reject: (error: Error) => void }
    >()
    let identified = false
    const fail = (error: Error): void => {
      for (const entry of pending.values()) {
        entry.reject(error)
      }
      pending.clear()
      if (!identified) {
        reject(error)
      }
    }
    const timer = setTimeout(() => {
      fail(new Error('OBS did not answer. Is OBS open with WebSocket server enabled?'))
      socket.terminate()
    }, CONNECT_TIMEOUT_MS)

    socket.on('error', (error) => fail(new Error(`Could not reach OBS: ${error.message}`)))
    socket.on('close', (code) => {
      clearTimeout(timer)
      if (identified) {
        options.onClose?.()
      }
      // Why 4009: obs-websocket's "authentication failed" close code.
      fail(
        new Error(
          code === 4009 ? 'OBS rejected the WebSocket password.' : 'The connection to OBS closed.'
        )
      )
    })
    socket.on('message', (raw) => {
      let parsed: unknown
      try {
        parsed = JSON.parse(raw.toString())
      } catch {
        return
      }
      const message = asRecord(parsed)
      if (!message) {
        return
      }
      const op = message.op
      // Why opcode dispatch first: 20 Hz meters and screenshot replies must avoid ZodError allocation per frame.
      if (op === 5) {
        if (!options.onEvent) {
          return
        }
        const data = asRecord(message.d)
        if (data && typeof data.eventType === 'string') {
          options.onEvent(data.eventType, asRecord(data.eventData) ?? {})
        }
        return
      }
      if (op === 7) {
        const data = asRecord(message.d)
        const status = data ? asRecord(data.requestStatus) : null
        if (
          !data ||
          typeof data.requestId !== 'string' ||
          !status ||
          typeof status.result !== 'boolean' ||
          typeof status.code !== 'number'
        ) {
          return
        }
        const entry = pending.get(data.requestId)
        pending.delete(data.requestId)
        if (status.result) {
          entry?.resolve(asRecord(data.responseData) ?? {})
        } else {
          const comment = typeof status.comment === 'string' ? status.comment : ''
          entry?.reject(
            new ObsRequestError(comment || `OBS request failed (${status.code}).`, status.code)
          )
        }
        return
      }
      if (op === 0) {
        const hello = helloSchema.safeParse(message)
        if (!hello.success) {
          return
        }
        const auth = hello.data.d.authentication
        if (auth && !password) {
          fail(new Error('OBS needs a WebSocket password, and none was found.'))
          socket.terminate()
          return
        }
        socket.send(
          JSON.stringify({
            op: 1,
            d: {
              rpcVersion: 1,
              eventSubscriptions: options.eventSubscriptions ?? 0,
              ...(auth && password
                ? { authentication: obsAuthString(password, auth.salt, auth.challenge) }
                : {})
            }
          })
        )
        return
      }
      if (op === 2) {
        identified = true
        clearTimeout(timer)
        resolve({
          request: (requestType, requestData) =>
            new Promise((resolveRequest, rejectRequest) => {
              const requestId = randomUUID()
              const requestTimer = setTimeout(() => {
                pending.delete(requestId)
                rejectRequest(new Error(`OBS did not answer ${requestType}.`))
              }, REQUEST_TIMEOUT_MS)
              pending.set(requestId, {
                resolve: (data) => {
                  clearTimeout(requestTimer)
                  resolveRequest(data)
                },
                reject: (error) => {
                  clearTimeout(requestTimer)
                  rejectRequest(error)
                }
              })
              socket.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }))
            }),
          close: () => socket.close()
        })
      }
    })
  })
}
