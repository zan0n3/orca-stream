import type { StreamOverlayPage } from '../../shared/stream-overlay'

// Why plain HTML/JS strings: OBS loads these in its own browser, outside the renderer bundle.
const STYLES = `
:root { color-scheme: dark; }
html, body { margin: 0; background: transparent; overflow: hidden; }
body {
  font: 600 22px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9), 0 0 6px rgba(0, 0, 0, 0.6);
}
#root { position: fixed; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; gap: 6px; padding: 12px; }
.item { background: rgba(0, 0, 0, 0.45); border-radius: 10px; padding: 6px 12px; overflow-wrap: anywhere; transition: opacity 0.6s; }
.item.faded { opacity: 0; }
.name { font-weight: 800; }
.action { font-style: italic; }
.agents { justify-content: flex-start; }
.agent { display: flex; align-items: center; gap: 10px; }
.dot { width: 12px; height: 12px; border-radius: 50%; flex: none; }
.state-working .dot { background: #4ade80; }
.state-blocked .dot, .state-waiting .dot { background: #fbbf24; }
.state-done .dot { background: #94a3b8; }
.meta { opacity: 0.75; font-weight: 500; }
.offline { opacity: 0.6; font-weight: 500; }
.plat { display: inline-block; margin-right: 8px; padding: 0 6px; border-radius: 4px; font-size: 15px; font-weight: 800; vertical-align: 2px; text-shadow: none; background: #ff0033; }
`

const SCRIPT = `
(() => {
  const params = new URLSearchParams(location.search)
  const page = document.body.dataset.page
  const root = document.getElementById('root')
  const maxItems = Math.max(1, Math.min(50, Number(params.get('max')) || 12))
  const fadeSeconds = Math.max(0, Number(params.get('fade')) || 0)
  const shown = new Map()
  const fadeTimers = new Map()
  const agentRows = new Map()
  let agents = []

  const el = (tag, className, text) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }

  const renderChat = (data) => {
    const recent = data.messages.slice(-maxItems)
    const keep = new Set(recent.map((m) => m.id))
    for (const [id, node] of shown) {
      if (!keep.has(id)) {
        const timer = fadeTimers.get(id)
        if (timer) { clearTimeout(timer); fadeTimers.delete(id) }
        node.remove()
        shown.delete(id)
      }
    }
    const fragment = document.createDocumentFragment()
    for (const message of recent) {
      if (shown.has(message.id)) continue
      const row = el('div', message.isAction ? 'item action' : 'item')
      if (message.platform === 'youtube') row.append(el('span', 'plat', 'YT'))
      const name = el('span', 'name', message.name)
      if (message.color) name.style.color = message.color
      row.append(name, document.createTextNode(message.isAction ? ' ' + message.text : ': ' + message.text))
      fragment.append(row)
      shown.set(message.id, row)
      if (fadeSeconds > 0) {
        const timer = setTimeout(() => { fadeTimers.delete(message.id); row.classList.add('faded') }, fadeSeconds * 1000)
        fadeTimers.set(message.id, timer)
      }
    }
    if (fragment.childNodes.length > 0) root.append(fragment)
  }

  const label = { working: 'Working', blocked: 'Needs input', waiting: 'Needs input', done: 'Done' }
  const title = (name) => name.charAt(0).toUpperCase() + name.slice(1)
  const elapsed = (since) => {
    const s = Math.max(0, Math.floor((Date.now() - since) / 1000))
    return s < 60 ? s + 's' : Math.floor(s / 60) + 'm'
  }
  const renderAgents = () => {
    const visible = agents.slice(0, maxItems)
    const keep = new Set(visible.map((a) => a.id))
    for (const [id, entry] of agentRows) {
      if (!keep.has(id)) { entry.row.remove(); agentRows.delete(id) }
    }
    for (let i = 0; i < visible.length; i++) {
      const agent = visible[i]
      const elapsedText = ' · ' + elapsed(agent.since)
      const signature = agent.agent + '|' + agent.state + '|' + (agent.tool || '')
      let entry = agentRows.get(agent.id)
      if (!entry || entry.signature !== signature) {
        const row = el('div', 'item agent state-' + agent.state)
        const text = el('span')
        text.append(el('span', 'name', title(agent.agent)), document.createTextNode(' ' + label[agent.state]))
        if (agent.tool) text.append(el('span', 'meta', ' · ' + agent.tool))
        const elapsedNode = el('span', 'meta', elapsedText)
        text.append(elapsedNode)
        row.append(el('span', 'dot'), text)
        if (entry) entry.row.replaceWith(row)
        entry = { row, elapsedNode, lastElapsed: elapsedText, signature, since: agent.since }
        agentRows.set(agent.id, entry)
      } else {
        entry.since = agent.since
        if (entry.lastElapsed !== elapsedText) {
          entry.elapsedNode.textContent = elapsedText
          entry.lastElapsed = elapsedText
        }
      }
      if (root.children[i] !== entry.row) {
        root.insertBefore(entry.row, root.children[i] || null)
      }
    }
  }
  const tickAgents = () => {
    if (agentRows.size === 0) return
    for (const entry of agentRows.values()) {
      const next = ' · ' + elapsed(entry.since)
      if (entry.lastElapsed !== next) {
        entry.elapsedNode.textContent = next
        entry.lastElapsed = next
      }
    }
  }

  const eventParams = new URLSearchParams(location.search)
  eventParams.set('page', page === 'chat' ? 'chat' : 'agents')
  const source = new EventSource('/overlay/events?' + eventParams.toString())
  if (page === 'chat') {
    source.addEventListener('chat', (event) => renderChat(JSON.parse(event.data)))
  } else {
    root.classList.add('agents')
    source.addEventListener('agents', (event) => { agents = JSON.parse(event.data).agents; renderAgents() })
    setInterval(tickAgents, 1000)
  }
})()
`

export function renderStreamOverlayPage(page: StreamOverlayPage): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Orca ${page} overlay</title>
<style>${STYLES}</style>
</head>
<body data-page="${page}">
<div id="root"></div>
<script src="/overlay/overlay.js"></script>
</body>
</html>`
}

export const STREAM_OVERLAY_SCRIPT = SCRIPT
