import type { ServerResponse } from 'node:http'
import type { StreamOverlayStatus } from '../../shared/stream-overlay'

export type StreamOverlayChannel = 'chat' | 'agents' | 'stats'

const ALL_CHANNELS: readonly StreamOverlayChannel[] = ['chat', 'agents', 'stats']
const MAX_EVENT_CLIENTS = 32
const MAX_CLIENT_BACKPRESSURE_BYTES = 256 * 1024

export function channelsForOverlayPage(page: string | null): ReadonlySet<StreamOverlayChannel> {
  if (page === 'chat') {
    return new Set<StreamOverlayChannel>(['chat'])
  }
  if (page === 'agents') {
    return new Set<StreamOverlayChannel>(['agents'])
  }
  return new Set<StreamOverlayChannel>(ALL_CHANNELS)
}

export function sameOverlayStatus(a: StreamOverlayStatus, b: StreamOverlayStatus): boolean {
  if (a.state !== b.state) {
    return false
  }
  if (a.state === 'listening' && b.state === 'listening') {
    return a.port === b.port
  }
  if (a.state === 'error' && b.state === 'error') {
    return a.port === b.port && a.message === b.message
  }
  return true
}

/** Manages SSE connections, per-page channel subscriptions, and write backpressure. */
export class StreamOverlayEventHub {
  private readonly clients = new Map<ServerResponse, ReadonlySet<StreamOverlayChannel>>()

  constructor(private readonly onClientsChange?: () => void) {}

  get size(): number {
    return this.clients.size
  }

  isFull(): boolean {
    return this.clients.size >= MAX_EVENT_CLIENTS
  }

  hasClients(channel?: StreamOverlayChannel): boolean {
    if (!channel) {
      return this.clients.size > 0
    }
    for (const subscribed of this.clients.values()) {
      if (subscribed.has(channel)) {
        return true
      }
    }
    return false
  }

  add(response: ServerResponse, channels: ReadonlySet<StreamOverlayChannel>): void {
    this.clients.set(response, channels)
    this.onClientsChange?.()
    const drop = (): void => this.remove(response)
    response.on('close', drop)
    response.on('error', drop)
  }

  writeChannel(channel: StreamOverlayChannel, chunk: string): void {
    for (const [client, subscribed] of this.clients) {
      if (subscribed.has(channel)) {
        this.writeClient(client, chunk)
      }
    }
  }

  writeAll(chunk: string): void {
    for (const client of this.clients.keys()) {
      this.writeClient(client, chunk)
    }
  }

  closeAll(): void {
    const hadClients = this.clients.size > 0
    for (const client of this.clients.keys()) {
      client.end()
    }
    this.clients.clear()
    if (hadClients) {
      this.onClientsChange?.()
    }
  }

  private remove(client: ServerResponse): void {
    if (this.clients.delete(client)) {
      this.onClientsChange?.()
    }
  }

  private writeClient(client: ServerResponse, chunk: string): void {
    if (client.destroyed || client.writableEnded) {
      this.remove(client)
      return
    }
    if (client.writableLength > MAX_CLIENT_BACKPRESSURE_BYTES) {
      client.destroy()
      this.remove(client)
      return
    }
    client.write(chunk)
  }
}
