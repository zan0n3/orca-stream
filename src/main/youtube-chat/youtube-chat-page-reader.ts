// Why an isolated world and DOM reads only: YouTube's page scripts cannot reach or patch this code,
// and its result is still treated as untrusted (sanitizeYouTubeChatScrape) before use.
export const YOUTUBE_CHAT_READER_WORLD_ID = 1_337

export const YOUTUBE_CHAT_READER_SCRIPT = `(() => {
  const textOf = (node) => {
    if (!node) return ''
    let out = ''
    for (const child of node.childNodes) {
      if (child.nodeType === 3) out += child.nodeValue
      else if (child.nodeName === 'IMG') out += child.getAttribute('alt') || ''
      else if (child.nodeType === 1) out += textOf(child)
      if (out.length > 600) break
    }
    return out
  }
  const list = document.querySelector('yt-live-chat-item-list-renderer')
  const rows = list
    ? [...list.querySelectorAll('#items > yt-live-chat-text-message-renderer, #items > yt-live-chat-paid-message-renderer')].slice(-300)
    : []
  const messages = rows.map((row) => ({
    id: row.id,
    author: textOf(row.querySelector('#author-name')),
    text: textOf(row.querySelector('#message')),
    authorType: row.getAttribute('author-type') || '',
    deleted: row.hasAttribute('is-deleted'),
    paidAmount: row.nodeName === 'YT-LIVE-CHAT-PAID-MESSAGE-RENDERER'
      ? textOf(row.querySelector('#purchase-amount, #purchase-amount-chip'))
      : null
  }))
  const input = [...document.querySelectorAll('yt-live-chat-message-input-renderer #input')]
    .find((el) => el.isContentEditable)
  return {
    chatPresent: Boolean(list),
    canSend: Boolean(input),
    notice: list ? '' : String(document.body ? document.body.innerText : '').slice(0, 400),
    messages
  }
})()`
