import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import type { TwitchChatMessage, TwitchChatSnapshot } from '../../shared/twitch-chat-types'
import { writePluginFileAtomically } from '../plugins/installation/plugin-atomic-file-write'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

// Why: a restart mid-stream should bring back recent chat, but day-old lines would mislead.
const MAX_AGE_MS = 12 * 60 * 60_000
const SAVE_DELAY_MS = 10_000

const historySchema = lazyZodSchema(() =>
  z.object({
    channel: z.string(),
    savedAt: z.number(),
    messages: z.array(
      z.object({
        id: z.string(),
        login: z.string(),
        displayName: z.string(),
        text: z.string(),
        isAction: z.boolean(),
        sentAt: z.number(),
        color: z.string().nullable()
      })
    )
  })
)

/** Keeps the last chat lines on disk so an Orca restart does not empty the chat log. */
export class TwitchChatHistoryStore {
  private timer: ReturnType<typeof setTimeout> | null = null
  private pending: TwitchChatSnapshot | null = null
  private lastSavedChannel: string | null = null
  private lastSavedMessages: readonly TwitchChatMessage[] | null = null
  private writing: Promise<void> = Promise.resolve()

  constructor(
    private readonly filePath: string,
    private readonly now: () => number = Date.now
  ) {}

  /** Saved messages for `channel`, or none when the file is missing, stale or for another channel. */
  async load(channel: string | null): Promise<TwitchChatMessage[]> {
    if (!channel) {
      return []
    }
    try {
      const saved = historySchema.safeParse(JSON.parse(await readFile(this.filePath, 'utf-8'))).data
      return saved && saved.channel === channel && this.now() - saved.savedAt < MAX_AGE_MS
        ? saved.messages
        : []
    } catch {
      return []
    }
  }

  /** Debounced; deletions (CLEARMSG/CLEARCHAT) are saved too because the snapshot already dropped them. */
  save(snapshot: TwitchChatSnapshot): void {
    if (!snapshot.channel) {
      return
    }
    if (
      snapshot.channel === this.lastSavedChannel &&
      snapshot.messages === this.lastSavedMessages
    ) {
      return
    }
    this.pending = snapshot
    this.timer ??= setTimeout(() => void this.flush(), SAVE_DELAY_MS)
    this.timer.unref?.()
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    const snapshot = this.pending
    this.pending = null
    if (!snapshot?.channel) {
      return this.writing
    }
    this.lastSavedChannel = snapshot.channel
    this.lastSavedMessages = snapshot.messages
    const run = this.writing.then(async () => {
      try {
        await writePluginFileAtomically(
          this.filePath,
          JSON.stringify({
            channel: snapshot.channel,
            savedAt: this.now(),
            messages: snapshot.messages
          })
        )
      } catch (error) {
        console.warn('[twitch-chat] could not save chat history:', error)
      }
    })
    this.writing = run
    return run
  }
}
