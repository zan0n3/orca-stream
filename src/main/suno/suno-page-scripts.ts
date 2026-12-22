// Scripts run inside the suno.com/create page of an Orca browser tab. Plain strings, not
// serialized functions, so bundler helpers can never leak into the page.
// Why DOM clicks with pointer events: Suno's menus open on pointerdown, not on click alone.

const PAGE_HELPERS = String.raw`
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const waitFor = async (find, timeoutMs, what) => {
    for (let waited = 0; waited <= timeoutMs; waited += 250) {
      const found = find()
      if (found) return found
      await sleep(250)
    }
    throw new Error('Suno page: ' + what + ' did not appear.')
  }
  const press = (element) => {
    for (const type of ['pointerover', 'pointerenter', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }))
    }
  }
  const byText = (selector, text, root = document) =>
    [...root.querySelectorAll(selector)].find((el) => el.innerText.trim() === text)
  const setValue = (element, value) => {
    const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const clipRow = (id) => {
    const link = document.querySelector('a[href="/song/' + id + '"]')
    let row = link
    while (row && row.querySelectorAll('[aria-label="More options"]').length !== 1) row = row.parentElement
    return row
  }
  // Why visible only: Suno keeps hidden cookie-consent dialogs in the DOM, which shadowed the download dialog.
  const openDialog = () => [...document.querySelectorAll('[role=dialog]')].find((el) => el.getBoundingClientRect().width > 0) ?? null
  const clipIds = () => [...new Set([...document.querySelectorAll('a[href^="/song/"]')].map((a) => a.getAttribute('href').slice(6)))]
`

/** Fills Advanced mode and presses Create; resolves to the clip ids that existed before. */
export function fillAndCreateScript(draft: {
  title: string
  style: string
  lyrics: string
}): string {
  return String.raw`(async () => {
    ${PAGE_HELPERS}
    const draft = ${JSON.stringify(draft)}
    const editor = () => document.querySelector('[aria-label="Lyrics editor"]')
    await waitFor(() => byText('[role=tab]', 'Advanced'), 20000, 'the Advanced tab')
    const advanced = byText('[role=tab]', 'Advanced')
    if (advanced.getAttribute('aria-selected') !== 'true') {
      press(advanced)
    }
    await waitFor(editor, 10000, 'the lyrics editor')
    const clear = document.querySelector('[aria-label="Clear all form inputs"]')
    if (clear && !clear.disabled) {
      press(clear)
      const confirm = await waitFor(() => byText('[role=alertdialog] button', 'Confirm'), 5000, 'the clear-form confirmation')
      press(confirm)
      await waitFor(() => editor() && editor().innerText.trim() === '', 5000, 'an empty lyrics editor')
    }
    const lyrics = editor()
    // Empty lyrics make Suno generate an instrumental, so a lyrics draft must land before Create.
    // Why the editor state, not a synthetic paste: Lexical drops the paste while the window lacks focus.
    const wanted = draft.lyrics.trim()
    const lexical = lyrics.__lexicalEditor
    if (lexical) {
      const children = []
      wanted.split('\n').forEach((line, index) => {
        if (index > 0) children.push({ type: 'linebreak', version: 1 })
        if (line) children.push({ detail: 0, format: 0, mode: 'normal', style: '', text: line, type: 'text', version: 1 })
      })
      const root = lexical.getEditorState().toJSON().root
      const paragraph = { children, direction: null, format: '', indent: 0, type: 'paragraph', version: 1, textFormat: 0, textStyle: '' }
      lexical.setEditorState(lexical.parseEditorState({ root: { ...root, children: [paragraph] } }))
    } else if (wanted) {
      lyrics.focus()
      const data = new DataTransfer()
      data.setData('text/plain', wanted)
      lyrics.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    }
    // Why drop all whitespace and read textContent: a hidden tab's innerText loses the line breaks.
    const squash = (text) => text.replace(/\s+/g, '')
    await waitFor(() => squash(lyrics.textContent) === squash(wanted), 5000, wanted ? 'the lyrics in the editor' : 'an empty lyrics editor')
    let form = lyrics
    while (form && !(form.querySelector('textarea[maxlength="1000"]') && form.querySelector('input[placeholder^="Song Title"]'))) {
      form = form.parentElement
    }
    if (!form) throw new Error('Suno page: the style and title fields were not found.')
    setValue(form.querySelector('textarea[maxlength="1000"]'), draft.style)
    setValue(form.querySelector('input[placeholder^="Song Title"]'), draft.title)
    const before = clipIds()
    const create = await waitFor(() => {
      const button = document.querySelector('[aria-label="Create song"]')
      return button && !button.disabled ? button : null
    }, 10000, 'an enabled Create button')
    press(create)
    return before
  })()`
}

/** True while a visible dialog (the download one) is still open. */
export const DIALOG_OPEN_SCRIPT = String.raw`(() => {
  ${PAGE_HELPERS}
  return openDialog() !== null
})()`

/** Lists clips not in `excludeIds` as { id, title, duration } without forcing layout reflows. */
export function listClipsScript(excludeIds: readonly string[] = []): string {
  return String.raw`(() => {
    ${PAGE_HELPERS}
    const skip = new Set(${JSON.stringify(excludeIds)})
    const findDuration = (row) => {
      if (!row) return ''
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
      let node
      while ((node = walker.nextNode())) {
        const text = node.nodeValue ? node.nodeValue.trim() : ''
        if (/^\d{1,2}:\d{2}$/.test(text)) return text
      }
      return ''
    }
    const seen = new Set()
    const out = []
    for (const link of document.querySelectorAll('a[href^="/song/"]')) {
      const href = link.getAttribute('href')
      if (!href) continue
      const id = href.slice(6)
      if (seen.has(id)) continue
      seen.add(id)
      if (seen.size > 40) break
      if (skip.has(id)) continue
      let row = link
      while (row && row.querySelectorAll('[aria-label="More options"]').length !== 1) row = row.parentElement
      out.push({ id, title: (link.textContent ?? '').trim(), duration: findDuration(row) })
    }
    return out
  })()`
}

export function togglePlayScript(id: string): string {
  return String.raw`(async () => {
    ${PAGE_HELPERS}
    const row = clipRow(${JSON.stringify(id)})
    if (!row) throw new Error('Suno page: that song is not in the list.')
    const play = row.querySelector('[aria-label^="Play "], [aria-label^="Pause "]')
    if (!play) throw new Error('Suno page: no play button for that song yet.')
    press(play)
    return true
  })()`
}

/** Opens More options → Download → MP3; resolves to the Unlock & Download button's centre (or null).
 * Why main clicks it: Suno ignores synthetic clicks on that button and only downloads on trusted input. */
export function downloadMp3Script(id: string): string {
  return String.raw`(async () => {
    ${PAGE_HELPERS}
    const dialog = openDialog
    // A dialog left open by an earlier attempt would swallow the clicks below.
    const leftover = dialog() && dialog().querySelector('[aria-label="Close"]')
    if (leftover) {
      press(leftover)
      await waitFor(() => !dialog(), 3000, 'the old dialog to close').catch(() => null)
    }
    const row = clipRow(${JSON.stringify(id)})
    if (!row) throw new Error('Suno page: that song is not in the list.')
    press(row.querySelector('[aria-label="More options"]'))
    press(await waitFor(() => byText('[role=menuitem]', 'Download'), 5000, 'the Download menu item'))
    const mp3 = await waitFor(() => dialog() && byText('button', 'MP3', dialog()), 5000, 'the MP3 option')
    // Why check first: formats are toggles and Suno remembers the last one, so pressing a ticked MP3 unticks it.
    if (!mp3.querySelector('svg')) press(mp3)
    const unlock = await waitFor(() => {
      // An already unlocked song shows plain "Download" (free to re-download).
      const button = dialog() && (byText('button', 'Unlock & Download', dialog()) ?? byText('button', 'Download', dialog()))
      return button && !button.disabled && mp3.querySelector('svg') ? button : null
    }, 15000, 'an enabled Unlock & Download button').catch(() => null)
    if (!unlock) return null
    unlock.scrollIntoView({ block: 'center' })
    await sleep(150)
    const rect = unlock.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  })()`
}
