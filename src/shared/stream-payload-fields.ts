/** Untyped payloads the stream features read: obs-websocket responses, Suno IPC and saved drafts. */
export function isPayloadRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function payloadField(value: unknown, key: string): unknown {
  return isPayloadRecord(value) ? value[key] : undefined
}

export function payloadString(value: unknown, key: string): string | null {
  const field = payloadField(value, key)
  return typeof field === 'string' ? field : null
}
