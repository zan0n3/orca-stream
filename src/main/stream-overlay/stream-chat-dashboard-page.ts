import { TWITCH_CHAT_MAX_MESSAGE_LENGTH } from '../../shared/twitch-chat-types'
import { TWITCH_CHAT_ASSISTANT_PREFIX } from '../../shared/twitch-chat-engagement'
import { STREAM_CHAT_DASHBOARD_STYLES } from './stream-chat-dashboard-styles'

const SCRIPT = `
(() => {
  const $ = (id) => document.getElementById(id)
  const el = (tag, className, text) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }
  const number = (value) => (value === null || value === undefined ? '–' : Number(value).toLocaleString())
  const duration = (since) => {
    const total = Math.max(0, Math.floor((Date.now() - since) / 1000))
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    return h > 0 ? h + 'h ' + String(m).padStart(2, '0') + 'm' : m + 'm ' + String(s).padStart(2, '0') + 's'
  }
  // Why: Twitch lets viewers pick near-black name colors that vanish on a dark background.
  const readable = (hex) => {
    if (!hex) return '#bf94ff'
    const n = parseInt(hex.slice(1), 16)
    const r = n >> 16, g = (n >> 8) & 255, b = n & 255
    const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    if (luma >= 0.45) return hex
    const mix = (c) => Math.round(c + (255 - c) * 0.5)
    return 'rgb(' + mix(r) + ',' + mix(g) + ',' + mix(b) + ')'
  }

  const messages = $('messages')
  const jump = $('jump')
  let following = true
  const shown = new Map()
  let emptyNode = null
  const atBottom = () => messages.scrollHeight - messages.scrollTop - messages.clientHeight <= 24
  const toBottom = () => { messages.scrollTop = messages.scrollHeight }
  messages.addEventListener('scroll', () => { following = atBottom(); jump.hidden = following }, { passive: true })
  jump.addEventListener('click', () => { following = true; jump.hidden = true; toBottom() })

  let channel = null
  const connectionText = { connecting: 'Connecting…', reconnecting: 'Reconnecting…', disabled: 'Chat off' }
  const renderChat = (data) => {
    if (data.channel !== channel) {
      channel = data.channel
      messages.replaceChildren()
      shown.clear()
      emptyNode = null
    }
    $('channel').textContent = channel ? channel : 'No channel set'
    $('connection').textContent = connectionText[data.status] || ''
    const keep = new Set(data.messages.map((m) => m.id))
    for (const [id, node] of shown) {
      if (!keep.has(id)) { node.remove(); shown.delete(id) }
    }
    const fragment = document.createDocumentFragment()
    for (const message of data.messages) {
      if (shown.has(message.id)) continue
      const row = el('div', message.isAction ? 'msg action' : 'msg')
      if (message.name.toLowerCase() === channel?.toLowerCase() && message.text.startsWith(${JSON.stringify(TWITCH_CHAT_ASSISTANT_PREFIX)})) row.classList.add('assistant')
      if (message.platform === 'youtube') row.append(el('span', 'plat', 'YT'))
      const name = el('span', 'name', message.name)
      name.style.color = readable(message.color)
      row.append(name, el('span', 'text', message.isAction ? ' ' + message.text : ': ' + message.text))
      fragment.append(row)
      shown.set(message.id, row)
    }
    if (fragment.childNodes.length > 0) messages.append(fragment)
    if (shown.size === 0 && !emptyNode) {
      emptyNode = el('div', 'empty', 'Waiting for messages…')
      messages.append(emptyNode)
    }
    if (shown.size > 0 && emptyNode) {
      emptyNode.remove()
      emptyNode = null
    }
    if (following) toBottom()
  }

  let stats = null
  const renderClock = () => {
    const live = Boolean(stats && stats.live && stats.startedAt)
    const elapsed = live ? duration(stats.startedAt) : ''
    $('uptime').textContent = elapsed
    $('session').textContent = live ? elapsed : '–'
    for (const entry of agentRows.values()) {
      const next = ' · ' + duration(entry.since)
      if (entry.lastElapsed !== next) {
        entry.elapsedNode.textContent = next
        entry.lastElapsed = next
      }
    }
  }
  const renderStats = () => {
    const live = Boolean(stats && stats.live)
    const badge = $('live-badge')
    badge.textContent = live ? 'LIVE' : 'OFFLINE'
    badge.classList.toggle('live', live)
    $('title').textContent = (stats && stats.title) || ''
    $('category').textContent = (stats && stats.category) || ''
    $('viewers').textContent = live ? number(stats.viewerCount) : '–'
    $('followers').textContent = number(stats && stats.followerCount)
    $('chatter-total').textContent = number(stats && stats.chatterCount)
    renderClock()
    const list = $('chatters')
    const note = $('chatters-note')
    if (!stats) {
      note.textContent = 'Sign in to Twitch in Orca settings to see viewers and who is in chat.'
      list.replaceChildren()
      return
    }
    if (!stats.chatters) {
      note.textContent = 'Twitch only shares the chatter list with the broadcaster and moderators.'
      list.replaceChildren()
      return
    }
    note.textContent = stats.chatters.length === 0 ? 'Nobody is in chat yet.' : ''
    const sorted = [...stats.chatters].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    const fragment = document.createDocumentFragment()
    for (const login of sorted) fragment.append(el('li', '', login))
    list.replaceChildren(fragment)
  }

  const agentLabel = { working: 'Working', blocked: 'Needs input', waiting: 'Needs input', done: 'Done' }
  const capitalize = (name) => name.charAt(0).toUpperCase() + name.slice(1)
  let agents = []
  const agentRows = new Map()
  let emptyAgentsNode = null
  const renderAgents = () => {
    const root = $('agents')
    if (agents.length === 0) {
      agentRows.clear()
      if (!emptyAgentsNode) {
        emptyAgentsNode = el('div', 'meta', 'No agents running.')
        root.replaceChildren(emptyAgentsNode)
      }
      return
    }
    if (emptyAgentsNode) {
      emptyAgentsNode.remove()
      emptyAgentsNode = null
    }
    const visible = agents.slice(0, 8)
    const keep = new Set(visible.map((a) => a.id))
    for (const [id, entry] of agentRows) {
      if (!keep.has(id)) { entry.row.remove(); agentRows.delete(id) }
    }
    for (let i = 0; i < visible.length; i++) {
      const agent = visible[i]
      const elapsedText = ' · ' + duration(agent.since)
      const signature = agent.agent + '|' + agent.state + '|' + (agent.tool || '')
      let entry = agentRows.get(agent.id)
      if (!entry || entry.signature !== signature) {
        const row = el('div', 'agent state-' + agent.state)
        const label = el('span', 'label')
        label.append(capitalize(agent.agent) + ' · ' + (agentLabel[agent.state] || agent.state))
        if (agent.tool) label.append(el('span', 'meta', ' · ' + agent.tool))
        const elapsedNode = el('span', 'meta', elapsedText)
        label.append(elapsedNode)
        row.append(el('span', 'dot'), label)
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
  setInterval(renderClock, 1000)

  // Why: only Orca's chat window has this bridge (its preload); a plain browser tab stays read-only.
  const bridge = window.orcaStreamChat
  const form = $('composer')
  const input = $('composer-input')
  const status = $('composer-status')
  let signedIn = false
  let sending = false
  const applyAuth = (auth) => {
    signedIn = Boolean(bridge && auth && auth.state === 'signed-in')
    input.disabled = !signedIn || sending
    input.placeholder = signedIn
      ? 'Chat as ' + auth.login
      : bridge ? 'Sign in to Twitch in Orca settings to chat' : 'Open this from Orca to chat'
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const text = input.value.trim()
    if (!text || sending || !signedIn) return
    sending = true
    input.disabled = true
    status.textContent = ''
    try {
      const result = await bridge.send(text)
      if (result.ok) input.value = ''
      else status.textContent = result.error
    } catch {
      status.textContent = 'Could not send the message.'
    }
    sending = false
    input.disabled = !signedIn
    input.focus()
    following = true
    toBottom()
  })
  applyAuth(null)
  if (bridge) {
    bridge.onAuthChanged(applyAuth)
    bridge.getAuthState().then(applyAuth, () => {})
  }

  const privacyButton = $('privacy')
  if (bridge && bridge.setPrivacy) {
    let privacy = { enabled: false, busy: false, error: null }
    const applyPrivacy = (next) => {
      if (!next) return
      privacy = next
      document.body.classList.toggle('blurred', privacy.enabled)
      privacyButton.textContent = privacy.busy ? 'Working…' : privacy.enabled ? 'STREAM BLURRED · Unblur' : 'Blur stream'
      privacyButton.disabled = privacy.busy
      privacyButton.setAttribute('aria-pressed', String(privacy.enabled))
      $('privacy-error').textContent = privacy.error || ''
    }
    privacyButton.hidden = false
    privacyButton.addEventListener('click', () => { bridge.setPrivacy(!privacy.enabled).then(applyPrivacy, () => {}) })
    bridge.onPrivacyChanged(applyPrivacy)
    bridge.getPrivacy().then(applyPrivacy, () => {})
  }

  const source = new EventSource('/overlay/events' + location.search)
  source.addEventListener('chat', (event) => renderChat(JSON.parse(event.data)))
  source.addEventListener('stats', (event) => { stats = JSON.parse(event.data).stats; renderStats() })
  source.addEventListener('agents', (event) => { agents = JSON.parse(event.data).agents; renderAgents() })
  renderStats()
  renderAgents()
})()
`

export function renderStreamChatDashboardPage(): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Orca Stream Chat</title>
<style>${STREAM_CHAT_DASHBOARD_STYLES}</style>
</head>
<body>
<header>
  <span id="live-badge" class="badge">OFFLINE</span>
  <div class="heading">
    <div class="heading-top"><span id="channel"></span><span id="uptime"></span><span id="category"></span><span id="connection"></span></div>
    <div id="title"></div>
  </div>
  <div id="privacy-error" role="alert"></div>
  <button id="privacy" type="button" hidden>Blur stream</button>
</header>
<div id="layout">
  <section id="chat-col">
    <div id="messages" role="log" aria-label="Chat messages"></div>
    <button id="jump" type="button" hidden>Jump to latest</button>
    <form id="composer" autocomplete="off">
      <div id="composer-status" role="alert"></div>
      <input id="composer-input" type="text" maxlength="${TWITCH_CHAT_MAX_MESSAGE_LENGTH}" aria-label="Chat message">
    </form>
  </section>
  <aside>
    <div class="tiles">
      <div class="tile viewers"><div class="tile-value" id="viewers">–</div><div class="tile-label">Viewers</div></div>
      <div class="tile"><div class="tile-value" id="followers">–</div><div class="tile-label">Followers</div></div>
      <div class="tile"><div class="tile-value" id="chatter-total">–</div><div class="tile-label">In chat</div></div>
      <div class="tile"><div class="tile-value" id="session">–</div><div class="tile-label">Live for</div></div>
    </div>
    <div class="section">Agents</div>
    <div id="agents"></div>
    <div class="section">In chat</div>
    <div id="chatters-note" class="note"></div>
    <ul id="chatters"></ul>
  </aside>
</div>
<script src="/overlay/dashboard.js"></script>
</body>
</html>`
}

export const STREAM_CHAT_DASHBOARD_SCRIPT = SCRIPT
