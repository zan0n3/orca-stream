/** A message the owner pinned in an Echol channel, kept in settings so it outlives the transcript. */
export type EcholPin = {
  id: string
  channelId: string
  threadId: string | null
  authorName: string
  botId: string | null
  text: string
  /** Epoch ms of the pin. */
  pinnedAt: number
  /** Epoch ms of the pinned message; with the author it names the source message. */
  sourceAt: number
}

export const ECHOL_PIN_TEXT_MAX = 8000
export const ECHOL_PINS_PER_CHANNEL_MAX = 100

/** Cuts `text` to the pin limit without leaving half of a surrogate pair at the end. */
export function capEcholPinText(text: string): string {
  if (text.length <= ECHOL_PIN_TEXT_MAX) {
    return text
  }
  const cut = text.slice(0, ECHOL_PIN_TEXT_MAX)
  const last = cut.charCodeAt(cut.length - 1)
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut
}

/** One source message per channel: the same author at the same moment. */
export function echolPinSourceKey(pin: Pick<EcholPin, 'authorName' | 'sourceAt'>): string {
  return `${pin.sourceAt}\u0000${pin.authorName}`
}
