const TITLE_WORDS = 8
/** Under the thread title's 80-character limit, with room for the ellipsis. */
const TITLE_MAX_CHARS = 60

/** A thread's title from the message it replies to: its first words as plain text, or null when it
 *  has none (an image alone, a code block alone). */
export function echolMessageThreadTitle(text: string): string | null {
  const plain = text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}|>|[-+*]|\d+[.)])\s+/gm, '')
    .replace(/\*\*|__|~~|[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!plain) {
    return null
  }
  const words = plain.split(' ')
  let title = words.slice(0, TITLE_WORDS).join(' ')
  const cut = words.length > TITLE_WORDS || title.length > TITLE_MAX_CHARS
  if (title.length > TITLE_MAX_CHARS) {
    title = title.slice(0, TITLE_MAX_CHARS).trimEnd()
  }
  return cut ? `${title}…` : title
}
