/* Browser adapter: URL state, native controls, and safe plain-text viewing. */
(() => {
  const {THEMES, TEMPLATES, encodePayload, decodePayload, cleanPrompt, applyTextAction, compress, decompress} = Scratchpad
  const editor = document.querySelector('#editor')
  const viewer = document.querySelector('#viewer')
  const drawer = document.querySelector('#drawer')
  const toggle = document.querySelector('#drawerToggle')
  const toast = document.querySelector('#toast')
  const counter = document.querySelector('#byteCounter')
  let state = {text: '', style: '', theme: 'crimson', mode: 'edit'}
  let revision = 0, timer, flashTimer, loading = false
  let history = [''], at = 0

  function flash(message) {
    clearTimeout(flashTimer)
    toast.textContent = message
    toast.title = message
    flashTimer = setTimeout(() => { toast.textContent = 'Ready' }, 5000)
  }
  function title() {
    const first = editor.value.split('\n', 1)[0].trim()
    document.title = first.startsWith('# ') ? `${first.slice(2).trim()} — HashPad` : 'HashPad — Stateless URL Scratchpad'
  }
  function count() {
    const length = location.href.length
    counter.textContent = `${length.toLocaleString()} chars in URL`
    counter.className = length < 2000 ? 'status-ok' : length <= 6000 ? 'status-warn' : 'status-crit'
    counter.title = 'Long URLs may exceed limits in browsers or sharing services.'
  }
  function setDrawer(open) {
    drawer.classList.toggle('collapsed', !open)
    drawer.inert = !open
    toggle.setAttribute('aria-expanded', String(open))
    if (!open) toggle.focus()
  }
  function renderViewer(text) {
    viewer.replaceChildren()
    const pattern = /https?:\/\/[^\s<>"'`]+/gi
    let end = 0
    for (const match of text.matchAll(pattern)) {
      viewer.append(document.createTextNode(text.slice(end, match.index)))
      const anchor = document.createElement('a')
      anchor.textContent = match[0]
      anchor.href = match[0]
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
      anchor.className = 'bundle-link'
      viewer.append(anchor)
      end = match.index + match[0].length
    }
    viewer.append(document.createTextNode(text.slice(end)))
  }
  // Keep legacy typography/color/layout declarations; exclude CSS capable of fetching resources.
  function safeStyle(css) {
    const allowed = new Set(['color', 'background-color', 'font', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-decoration', 'text-transform', 'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'tab-size', 'white-space'])
    const parsed = document.createElement('span').style
    parsed.cssText = css
    const safe = document.createElement('span').style
    for (const property of parsed) if (allowed.has(property) && !/(?:url\s*\(|image-set\s*\(|var\s*\(|attr\s*\(|\\)/i.test(parsed.getPropertyValue(property))) safe.setProperty(property, parsed.getPropertyValue(property))
    return safe.cssText
  }
  function apply() {
    editor.value = state.text
    editor.style.cssText = safeStyle(state.style)
    viewer.style.cssText = safeStyle(state.style)
    document.documentElement.dataset.theme = state.theme
    document.body.classList.toggle('is-view', state.mode === 'view')
    editor.readOnly = state.mode === 'view'
    document.querySelector('#view-mode').checked = state.mode === 'view'
    document.querySelectorAll('[data-tpl],[data-tx]').forEach(button => { button.disabled = state.mode === 'view' })
    document.querySelectorAll('[data-theme-val]').forEach(button => {
      const active = button.dataset.themeVal === state.theme
      button.classList.toggle('active', active)
      button.setAttribute('aria-pressed', String(active))
    })
    if (state.mode === 'view') renderViewer(state.text)
    title()
  }
  function snapshot(mode = state.mode) { return {...state, text: editor.value, mode} }
  async function urlFor(documentState) {
    const hash = await compress(encodePayload(documentState))
    const url = new URL(location.href)
    url.hash = hash
    return url.href
  }
  async function save(push = false) {
    clearTimeout(timer)
    const version = ++revision
    const documentState = snapshot()
    state.text = documentState.text
    title()
    try {
      const url = await urlFor(documentState)
      if (version !== revision || loading) return
      historyMethod(push, url)
      count()
    } catch (error) { if (version === revision) flash(`Could not save URL: ${error.message}`) }
  }
  function historyMethod(push, url) { window.history[push ? 'pushState' : 'replaceState'](null, '', url) }
  async function load() {
    clearTimeout(timer)
    const version = ++revision
    loading = true
    const hash = location.hash.slice(1)
    let next = {text: '', style: '', theme: 'crimson', mode: 'edit'}
    if (hash && hash !== 'new') {
      try { next = decodePayload(await decompress(hash)) }
      catch {
        let text = hash
        try { text = decodeURIComponent(hash) } catch { /* Preserve malformed URI as literal text. */ }
        next.text = text
      }
    }
    if (version !== revision) return
    state = next
    loading = false
    apply()
    history = [state.text]; at = 0
    count()
  }
  function record(value) {
    if (history[at] === value) return
    history.splice(at + 1)
    history.push(value)
    if (history.length > 200) history.shift()
    at = history.length - 1
  }
  function change(value) {
    if (state.mode === 'view') return
    record(editor.value)
    editor.value = value
    record(value)
    state.text = value
    save()
  }
  function undo(redo = false) {
    if (state.mode === 'view') return
    at = Math.max(0, Math.min(history.length - 1, at + (redo ? 1 : -1)))
    editor.value = history[at]
    state.text = editor.value
    save()
  }
  async function copy(text, message) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(text)
      flash(message)
    } catch {
      const field = document.querySelector('#copyFallbackText')
      field.value = text
      const dialog = document.querySelector('#copyFallback')
      if (!dialog.open) dialog.showModal()
      field.focus(); field.select()
      flash('Clipboard unavailable; copy manually.')
    }
  }
  async function share(mode) {
    try { await copy(await urlFor(snapshot(mode)), `${mode === 'view' ? 'View' : 'Edit'} link copied`) }
    catch (error) { flash(`Could not create link: ${error.message}`) }
  }
  function download(type) {
    const text = editor.value
    let content = text
    if (type === 'html') {
      const doc = document.implementation.createHTMLDocument(document.title)
      const charset = doc.createElement('meta'); charset.setAttribute('charset', 'utf-8'); doc.head.prepend(charset)
      const meta = doc.createElement('meta'); meta.name = 'viewport'; meta.content = 'width=device-width, initial-scale=1'; doc.head.append(meta)
      const style = doc.createElement('style'); style.textContent = 'body{margin:0;padding:2rem;font:15px/1.65 monospace;background:' + getComputedStyle(document.documentElement).getPropertyValue('--bg') + ';color:' + getComputedStyle(document.documentElement).getPropertyValue('--text') + '}pre{white-space:pre-wrap;overflow-wrap:anywhere}'; doc.head.append(style)
      const pre = doc.createElement('pre'); pre.textContent = text; pre.style.cssText = safeStyle(state.style); doc.body.append(pre)
      content = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML
    }
    const url = URL.createObjectURL(new Blob([content], {type: type === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8'}))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = (document.title.replace(/[<>:"/\\|?*]/g, '_') || 'HashPad') + '.' + (type === 'html' ? 'html' : 'txt'); anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  toggle.addEventListener('click', () => setDrawer(drawer.classList.contains('collapsed')))
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.code === 'Backslash') { event.preventDefault(); setDrawer(drawer.classList.contains('collapsed')) }
    if (event.key === 'Escape' && !drawer.classList.contains('collapsed')) setDrawer(false)
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS') { event.preventDefault(); download('html') }
  })
  editor.addEventListener('input', () => {
    if (state.mode === 'view') { editor.value = state.text; return }
    loading = false
    ++revision
    state.text = editor.value
    record(editor.value)
    title()
    clearTimeout(timer)
    timer = setTimeout(save, 180)
  })
  editor.addEventListener('blur', () => { if (!loading && state.mode !== 'view') save() })
  editor.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && (event.code === 'KeyZ' || event.code === 'KeyY')) { event.preventDefault(); undo(event.shiftKey || event.code === 'KeyY') }
  })
  editor.addEventListener('beforeinput', event => {
    if (state.mode === 'view') event.preventDefault()
    if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') { event.preventDefault(); undo(event.inputType === 'historyRedo') }
  })
  document.querySelector('#copyEditUrl').addEventListener('click', () => share('edit'))
  document.querySelector('#copyViewUrl').addEventListener('click', () => share('view'))
  for (const id of ['copyCleanText', 'copyCleanPrompt']) document.querySelector('#' + id).addEventListener('click', () => copy(cleanPrompt(editor.value), 'Text copied'))
  document.querySelectorAll('[data-tpl]').forEach(button => button.addEventListener('click', () => {
    if (state.mode === 'view') return
    change((editor.value ? editor.value + '\n\n' : '') + TEMPLATES[button.dataset.tpl]); flash('Template inserted')
  }))
  document.querySelectorAll('[data-tx]').forEach(button => button.addEventListener('click', () => {
    if (state.mode === 'view') return
    if (button.dataset.tx === 'clear' && editor.value && !confirm('Clear this pad? You can undo this change.')) return
    try {
      if (button.dataset.tx === 'undo') undo()
      else change(applyTextAction(editor.value, button.dataset.tx))
      flash('Applied')
    } catch (error) { flash(`Invalid input: ${error.message}`) }
  }))
  document.querySelectorAll('[data-theme-val]').forEach(button => button.addEventListener('click', () => {
    if (!THEMES.includes(button.dataset.themeVal)) return
    state.theme = button.dataset.themeVal; state.text = editor.value; apply(); save(); flash('Theme saved')
  }))
  document.querySelector('#view-mode').addEventListener('change', event => {
    state.text = editor.value; state.mode = event.target.checked ? 'view' : 'edit'; apply(); save(true)
  })
  document.querySelector('#cloneEditBtn').addEventListener('click', () => {
    state.mode = 'edit'; apply(); save(true); editor.focus(); flash('Switched to Edit')
  })
  document.querySelector('#save-as-text').addEventListener('click', () => download('txt'))
  document.querySelector('#save-as-html').addEventListener('click', () => download('html'))
  addEventListener('hashchange', load)
  addEventListener('popstate', load)
  if ('serviceWorker' in navigator && ['http:', 'https:'].includes(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => flash('Offline cache unavailable.'))
  load()
})()
