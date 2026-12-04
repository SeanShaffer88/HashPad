/* One URL pipeline owns all workspaces and protection transitions. */
;(() => {
  const $ = (id) => document.getElementById(id)
  const editor = $('editor'),
    viewer = $('viewer'),
    drawer = $('drawer'),
    toggle = $('drawerToggle')
  const defaults = (type) => ({
    v: 2,
    type,
    mode: 'edit',
    theme: state?.theme || 'crimson',
    enc: false,
    data: ''
  })
  let state = null,
    session = null,
    lockedHash = '',
    protection = 'plain',
    busy = false,
    revision = 0,
    timer,
    flashTimer
  let bundle = null,
    extras = null
  let undoHistory = [''],
    at = 0,
    legacyStyle = ''
  const oldUI = ModulesUI.create({
      changed,
      notify: flash,
      copy: (text) => {
        if (allowPlain('Copy')) return copy(text, 'Copied')
      },
      chart: (data) => newNote('chart', data, 'Calculation Chart')
    }),
    extendedUI = ToolkitUI.create({
      changed,
      notify: flash,
      rerender: render,
      svg: (node) => extras.exportSVG(node)
    })
  const ui = {
    render(doc) {
      if (['note', 'diff', 'calc', 'board'].includes(doc.type)) {
        extendedUI.scrub()
        oldUI.render(doc)
      } else {
        oldUI.scrub()
        extendedUI.render(doc, $('workspacePane'))
      }
    },
    capture() {
      return ['note', 'diff', 'calc', 'board'].includes(state?.type)
        ? oldUI.capture()
        : extendedUI.capture()
    },
    disable(value) {
      oldUI.disable(value)
      extendedUI.disable(value)
    },
    scrub() {
      oldUI.scrub()
      extendedUI.scrub()
    }
  }
  function wire(doc) {
    if (!bundle) return doc
    const data = structuredClone(bundle)
    data.notes[data.active] = {
      ...data.notes[data.active],
      type: doc.type,
      data: doc.data
    }
    return Workspace.validateDocument({
      v: 3,
      type: 'workspace',
      mode: doc.mode,
      theme: doc.theme,
      enc: false,
      data
    })
  }
  function adopt(doc) {
    bundle = doc.v === 3 ? structuredClone(doc.data) : null
    if (bundle) {
      const note = bundle.notes[bundle.active]
      return Workspace.validateDocument({
        v: 2,
        type: note.type,
        mode: doc.mode,
        theme: doc.theme,
        enc: false,
        data: note.data
      })
    }
    return doc
  }
  function syncBundle() {
    if (bundle && state)
      bundle.notes[bundle.active] = {
        ...bundle.notes[bundle.active],
        type: state.type,
        data: capture().data
      }
  }
  function newNote(type = 'note', data = '', name = 'Untitled') {
    if (busy || !state || state.mode === 'view') return
    syncBundle()
    if (!bundle)
      bundle = {
        id: newId(),
        active: 0,
        notes: [
          {
            id: newId(),
            title: 'Note 1',
            type: state.type,
            data: capture().data
          }
        ]
      }
    if (bundle.notes.length >= 32) {
      flash('Workspace limit: 32 notes.')
      return
    }
    bundle.notes.push({
      id: newId(),
      title: name.slice(0, 120),
      type,
      data
    })
    bundle.active = bundle.notes.length - 1
    state = { ...state, type, data }
    undoHistory = [data]
    at = 0
    render()
    save()
  }
  function newId() {
    return (
      globalThis.crypto?.randomUUID?.() ||
      'note-' +
        Date.now().toString(36) +
        '-' +
        Math.random().toString(36).slice(2)
    )
  }
  function activateNote(index) {
    if (busy || !state || !bundle || !bundle.notes[index]) return
    syncBundle()
    bundle.active = index
    const note = bundle.notes[index]
    state = { ...state, type: note.type, data: note.data }
    undoHistory = [state.data]
    at = 0
    render()
    save()
  }
  function removeNote() {
    if (busy || !state || state.mode === 'view') return
    if (!bundle) {
      state = { ...state, type: 'note', data: '' }
    } else {
      syncBundle()
      bundle.notes.splice(bundle.active, 1)
      bundle.active = Math.max(0, bundle.active - 1)
      if (!bundle.notes.length) {
        bundle = null
        state = { ...state, type: 'note', data: '' }
      } else {
        const note = bundle.notes[bundle.active]
        state = { ...state, type: note.type, data: note.data }
      }
    }
    undoHistory = [state.data]
    at = 0
    render()
    save()
  }
  async function wipeActive() {
    if (busy || !state || state.mode === 'view' || protection === 'locked')
      return
    if (
      !confirm(
        'Copy active note as plaintext, then clear it locally? Other notes remain. Old links, history, clipboard and saved snapshots cannot be erased.'
      )
    )
      return
    const version = begin(),
      key = session
    try {
      await navigator.clipboard.writeText(capture().data)
      if (!current(version) || key !== session) return
      const currentBundle = bundle ? structuredClone(bundle) : null
      let next = { ...state, type: 'note', data: '' }
      if (currentBundle) {
        currentBundle.notes.splice(currentBundle.active, 1)
        currentBundle.active = Math.max(0, currentBundle.active - 1)
        if (currentBundle.notes.length) {
          const n = currentBundle.notes[currentBundle.active]
          next = { ...state, type: n.type, data: n.data }
        }
      }
      const remaining = currentBundle?.notes.length ? currentBundle : null
      const document = remaining
        ? Workspace.validateDocument({
            v: 3,
            type: 'workspace',
            mode: state.mode,
            theme: state.theme,
            enc: false,
            data: remaining
          })
        : next
      const hash = remaining
        ? key
          ? await HashVault.seal(document, key)
          : '#' +
            (await Scratchpad.compress(Workspace.encodeDocument(document)))
        : ''
      if (!current(version) || key !== session) return
      bundle = remaining
      state = next
      undoHistory = [next.data]
      at = 0
      ui.scrub()
      editor.value = ''
      viewer.replaceChildren()
      $('copyFallbackText').value = ''
      commit(hash)
      setBusy(false)
      render()
      flash('Active note copied and cleared locally.')
    } catch (error) {
      if (current(version)) {
        setBusy(false)
        flash('Wipe stopped: ' + error.message)
      }
    }
  }
  function replaceActive(data) {
    if (busy || !state || state.mode === 'view')
      throw Error('Switch to Edit to change text.')
    state = capture()
    state.data = data
    if (state.type === 'note') editor.value = data
    record(data)
    render()
    save()
  }
  state = defaults('note')
  function flash(message) {
    clearTimeout(flashTimer)
    $('toast').textContent = message
    $('toast').title = message
    flashTimer = setTimeout(() => {
      $('toast').textContent = 'Ready'
    }, 5000)
  }
  function setDrawer(open) {
    drawer.classList.toggle('collapsed', !open)
    drawer.inert = !open
    toggle.setAttribute('aria-expanded', String(open))
    if (!open) toggle.focus()
  }
  function count() {
    extras?.updated()
    const length = location.href.length
    $('byteCounter').textContent = `${length.toLocaleString()} chars in URL`
    $('byteCounter').className =
      length < 2000
        ? 'status-ok'
        : length <= 6000
          ? 'status-warn'
          : 'status-crit'
  }
  function title() {
    if (protection !== 'plain') {
      document.title = 'HashVault — Protected Workspace'
      return
    }
    const first = plainText().split('\n', 1)[0].trim()
    document.title = first.startsWith('# ')
      ? `${first.slice(2).trim()} — HashPad`
      : 'HashPad — Stateless URL Scratchpad'
  }
  function safeStyle(css) {
    const allowed = new Set([
      'color',
      'background-color',
      'font',
      'font-family',
      'font-size',
      'font-style',
      'font-weight',
      'line-height',
      'letter-spacing',
      'word-spacing',
      'text-align',
      'text-decoration',
      'text-transform',
      'padding',
      'padding-top',
      'padding-right',
      'padding-bottom',
      'padding-left',
      'tab-size',
      'white-space'
    ])
    const parsed = document.createElement('span').style,
      safe = document.createElement('span').style
    parsed.cssText = css
    for (const property of parsed)
      if (
        allowed.has(property) &&
        !/(?:url\s*\(|image-set\s*\(|var\s*\(|attr\s*\(|\\)/i.test(
          parsed.getPropertyValue(property)
        )
      )
        safe.setProperty(property, parsed.getPropertyValue(property))
    return safe.cssText
  }
  function renderViewer(text) {
    viewer.replaceChildren()
    const pattern = /https?:\/\/[^\s<>"'`]+/gi
    let end = 0
    for (const match of text.matchAll(pattern)) {
      viewer.append(document.createTextNode(text.slice(end, match.index)))
      const link = document.createElement('a')
      link.textContent = match[0]
      link.href = match[0]
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.className = 'bundle-link'
      viewer.append(link)
      end = match.index + match[0].length
    }
    viewer.append(document.createTextNode(text.slice(end)))
  }
  function plainText(doc = state) {
    return doc
      ? doc === state && doc.type === 'note'
        ? editor.value
        : doc.data
      : ''
  }
  function capture(mode = state?.mode) {
    if (!state) throw new Error('Unlock this workspace first.')
    return Workspace.validateDocument({
      v: 2,
      type: state.type,
      mode,
      theme: state.theme,
      enc: false,
      data: state.type === 'note' ? editor.value : ui.capture()
    })
  }
  function setBusy(value) {
    busy = value
    editor.disabled = value
    ui.disable(value)
    document
      .querySelectorAll(
        '#drawer button,#drawer input,#drawer select,#vaultPanel button,#vaultPanel input,#vaultDialog button,#vaultDialog input'
      )
      .forEach((node) => {
        node.disabled = value
      })
    if (!value) controls()
  }
  function controls() {
    const locked = protection === 'locked',
      protectedLink = protection !== 'plain',
      view = state?.mode === 'view'
    const panel = $('vaultPanel')
    $('lockedSurface').append(panel)
    panel.hidden = !locked
    $('lockedSurface').hidden = !locked

    document.querySelectorAll('button[data-workspace]').forEach((button) => {
      button.disabled = locked || busy
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.workspace === state?.type)
      )
    })
    $('vaultProtect').hidden = protectedLink
    $('vaultLock').hidden = protection !== 'unlocked'
    $('vaultRemove').hidden = protection !== 'unlocked'
    $('vaultStatus').textContent = locked
      ? 'Locked'
      : protection === 'unlocked'
        ? 'Unlocked · Encrypted Links'
        : 'Unprotected'
    if (!globalThis.crypto?.subtle) {
      $('vaultProtect').disabled = true
      $('vaultStatus').textContent =
        'Vault needs Web Crypto (HTTPS / localhost).'
    }
    $('copyCleanText').textContent = protectedLink
      ? 'Copy Decrypted Text'
      : 'Copy Clean Text'
    $('copyCleanPrompt').textContent = protectedLink
      ? 'Copy Decrypted Prompt'
      : 'Copy Clean Prompt'
    $('save-as-text').textContent = protectedLink
      ? 'Export Decrypted TXT'
      : 'Save as TXT'
    $('save-as-html').textContent = protectedLink
      ? 'Export Decrypted HTML'
      : 'Save as HTML'
    document.querySelectorAll('[data-tpl],[data-tx]').forEach((button) => {
      button.disabled = busy || locked || view || state?.type !== 'note'
    })
    for (const id of [
      'copyCleanText',
      'copyCleanPrompt',
      'save-as-text',
      'save-as-html',
      'view-mode',
      'copyEditUrl',
      'copyViewUrl'
    ])
      $(id).disabled = busy || locked
    extras?.render()
  }
  function render() {
    if (!state) return
    document.documentElement.dataset.theme = state.theme
    document.body.classList.toggle('is-view', state.mode === 'view')
    document.body.dataset.workspace = state.type
    $('view-mode').checked = state.mode === 'view'
    $('workspaceNotice').textContent =
      'One text source. Choose a view or press Ctrl+K.'
    editor.hidden = state.type !== 'note' || state.mode === 'view'
    viewer.hidden = state.type !== 'note' || state.mode !== 'view'
    editor.value = state.type === 'note' ? state.data : ''
    editor.readOnly = state.mode === 'view'
    editor.style.cssText = state.type === 'note' ? safeStyle(legacyStyle) : ''
    viewer.style.cssText = editor.style.cssText
    viewer.replaceChildren()
    if (state.type === 'note' && state.mode === 'view') renderViewer(state.data)
    ui.render(state)
    document.querySelectorAll('[data-theme-val]').forEach((button) => {
      const active = button.dataset.themeVal === state.theme
      button.classList.toggle('active', active)
      button.setAttribute('aria-pressed', String(active))
    })
    suggest()
    controls()
    title()
    count()
    extras?.render()
  }
  function suggest() {
    const suggestion = $('viewSuggestion'),
      candidate =
        state?.type === 'note' && /(?:^|\n)[-*]\s+\[[ xX]\]/.test(state.data)
          ? 'board'
          : state?.type === 'note' &&
              (state.data.includes(ModulesUI.DELIMITER) ||
                /(?:^|\n)===\r?\n/.test(state.data))
            ? 'diff'
            : ''
    suggestion.hidden = !candidate
    suggestion.textContent =
      candidate === 'board' ? 'Open as Board' : 'Open as Diff'
    suggestion.onclick = () => switchWorkspace(candidate)
  }
  function scrub() {
    bundle = null
    extras?.scrub()
    editor.value = ''
    editor.removeAttribute('style')
    viewer.replaceChildren()
    viewer.removeAttribute('style')
    ui.scrub()
    $('copyFallbackText').value = ''
    $('vaultPassphrase').value = ''
    $('vaultConfirm').value = ''
    $('vaultUnlockPassphrase').value = ''
    if ($('vaultDialog').open) $('vaultDialog').close()
    if ($('copyFallback').open) $('copyFallback').close()
    $('viewSuggestion').hidden = true
    undoHistory = []
    at = 0
    state = null
    session = null
    legacyStyle = ''
    editor.hidden = true
    viewer.hidden = true
    document.body.classList.remove('is-view')
    document.title = 'HashVault — Protected Workspace'
  }
  async function hashFor(doc, key = session) {
    doc = wire(doc)
    if (key) return HashVault.seal(doc, key)
    const text = Workspace.encodeDocument(doc)
    const hash = '#' + (await Scratchpad.compress(text))
    if (hash.length > 2000000)
      throw new Error(
        'Document exceeds the URL size limit. Your text was kept.'
      )
    return hash
  }
  async function currentLink() {
    if (!state) return location.href
    const version = revision,
      key = session,
      doc = capture()
    const hash = await hashFor(doc, key)
    if (version !== revision || key !== session || busy)
      throw Error('Workspace changed. Try again.')
    return fullURL(hash)
  }
  function fullURL(hash) {
    const base = globalThis.HashPadHost?.shareBaseURL
    const url = new URL(base ? HashWorkflow.shareBase(base) : location.href)
    url.hash = hash
    return url.href
  }
  function commit(hash, push = false) {
    const url = new URL(location.href)
    url.hash = hash
    window.history[push ? 'pushState' : 'replaceState'](null, '', url.href)
    count()
  }
  function record(text) {
    if (undoHistory[at] === text) return
    undoHistory.splice(at + 1)
    undoHistory.push(text)
    if (undoHistory.length > 200) undoHistory.shift()
    at = undoHistory.length - 1
  }
  function changed(value) {
    if (busy || protection === 'locked' || !state || state.mode === 'view')
      return
    ++revision
    if (state.type === 'note') {
      state.data = editor.value
      record(editor.value)
    } else if (typeof value === 'string') {
      state.data = value
      record(value)
    }
    title()
    suggest()
    clearTimeout(timer)
    timer = setTimeout(save, 180)
  }
  async function save(push = false) {
    clearTimeout(timer)
    if (busy || !state || protection === 'locked') return
    const version = ++revision,
      key = session
    try {
      const doc = capture(),
        hash = await hashFor(doc, key)
      if (version !== revision || busy || key !== session) return
      state = doc
      commit(hash, push)
    } catch (error) {
      if (version === revision) flash('Could not save: ' + error.message)
    }
  }
  function begin() {
    clearTimeout(timer)
    const version = ++revision
    setBusy(true)
    return version
  }
  function current(version) {
    return version === revision
  }
  async function switchWorkspace(name) {
    if (
      busy ||
      !state ||
      protection === 'locked' ||
      !Workspace.types.includes(name) ||
      name === state.type
    )
      return
    const version = begin(),
      key = session
    try {
      const next = { ...capture(), type: name },
        hash = await hashFor(next, key)
      if (!current(version)) return
      state = next
      commit(hash)
      setBusy(false)
      render()
    } catch (error) {
      if (current(version)) {
        setBusy(false)
        flash(error.message)
      }
    }
  }
  async function load() {
    clearTimeout(timer)
    const version = ++revision,
      hash = location.hash
    scrub()
    lockedHash = ''
    busy = false
    if (HashVault.isVaultHash(hash)) {
      protection = 'locked'
      lockedHash = hash
      controls()
      count()
      try {
        await HashVault.parseEnvelope(hash)
      } catch {
        if (current(version)) flash('Could not unlock this link.')
      }
      return
    }
    protection = 'plain'
    setBusy(true)
    try {
      let doc
      if (!hash || hash === '#new') doc = defaults('note')
      else {
        let decoded
        try {
          decoded = await Scratchpad.decompress(hash.slice(1), 6000000)
        } catch (error) {
          if (error.message.includes('document limit')) throw error
          try {
            decoded = decodeURIComponent(hash.slice(1))
          } catch {
            decoded = hash.slice(1)
          }
        }
        let encodedObject
        try {
          encodedObject = JSON.parse(decoded)
        } catch {
          /* Literal text. */
        }
        if (encodedObject?.enc === true) {
          if (!current(version)) return
          protection = 'locked'
          lockedHash = '#vault1.' + hash.slice(1)
          setBusy(false)
          controls()
          title()
          count()
          try {
            await HashVault.parseEnvelope(lockedHash)
          } catch {
            flash('Could not unlock this link.')
          }
          return
        }
        if (new TextEncoder().encode(decoded).length > 4000000)
          throw new Error('Document limit exceeded.')
        legacyStyle = Scratchpad.decodePayload(decoded).style || ''
        doc = Workspace.decodeDocument(decoded)
      }
      if (!current(version)) return
      state = adopt(doc)
      undoHistory = [state.data]
      at = 0
      setBusy(false)
      render()
    } catch {
      if (current(version)) {
        state = defaults('note')
        setBusy(false)
        render()
        flash('Invalid workspace data. Link was not changed.')
      }
    }
  }
  async function protect() {
    if (busy || protection !== 'plain') return
    const pass = $('vaultPassphrase').value,
      confirmPass = $('vaultConfirm').value
    $('vaultPassphrase').value = ''
    $('vaultConfirm').value = ''
    if (!pass || pass !== confirmPass) {
      flash('Enter matching passphrases.')
      return
    }
    const version = begin()
    try {
      const doc = capture(),
        key = await HashVault.createSession(pass),
        hash = await hashFor(doc, key)
      if (!current(version)) return
      state = doc
      session = key
      protection = 'unlocked'
      commit(hash)
      setBusy(false)
      $('vaultDialog').close()
      render()
      await copy(fullURL(hash), 'Encrypted link copied')
      flash('Protected. Earlier plaintext links cannot be erased.')
    } catch {
      if (current(version)) {
        setBusy(false)
        flash('Could not protect this workspace. Your draft was kept.')
      }
    }
  }
  async function unlock() {
    if (busy || protection !== 'locked') return
    const pass = $('vaultUnlockPassphrase').value
    $('vaultUnlockPassphrase').value = ''
    const version = begin()
    try {
      const result = await HashVault.unlock(
        await HashVault.parseEnvelope(lockedHash),
        pass
      )
      if (!current(version)) return
      state = adopt(result.document)
      session = result.session
      protection = 'unlocked'
      undoHistory = [state.data]
      at = 0
      setBusy(false)
      render()
      flash('Unlocked')
    } catch {
      if (current(version)) {
        setBusy(false)
        controls()
        flash('Could not unlock this link.')
      }
    }
  }
  async function lock() {
    if (busy || protection !== 'unlocked') return
    const version = begin(),
      key = session
    try {
      const hash = await hashFor(capture(), key)
      if (!current(version)) return
      commit(hash)
      lockedHash = hash
      scrub()
      protection = 'locked'
      setBusy(false)
      controls()
      flash('Locked')
    } catch {
      if (current(version)) {
        setBusy(false)
        flash('Could not lock. Your unlocked text was kept.')
      }
    }
  }
  async function removeProtection() {
    if (
      busy ||
      protection !== 'unlocked' ||
      !confirm(
        'Remove protection? This workspace will be stored as plaintext in its URL.'
      )
    )
      return
    const version = begin()
    try {
      const doc = capture(),
        hash = await hashFor(doc, null)
      if (!current(version)) return
      state = doc
      session = null
      protection = 'plain'
      commit(hash)
      setBusy(false)
      render()
      flash('Protection removed')
    } catch {
      if (current(version)) {
        setBusy(false)
        flash('Could not remove protection. Your encrypted workspace was kept.')
      }
    }
  }
  async function copy(text, message) {
    const version = revision,
      key = session
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(text)
      if (version === revision && key === session) flash(message)
    } catch {
      if (version !== revision || key !== session || protection === 'locked')
        return
      $('copyFallbackText').value = text
      if (!$('copyFallback').open) $('copyFallback').showModal()
      $('copyFallbackText').focus()
      $('copyFallbackText').select()
      flash('Clipboard unavailable; copy manually.')
    }
  }
  async function share(mode) {
    if (busy || !state || protection === 'locked') return
    const version = revision,
      key = session
    try {
      const doc = capture(mode),
        hash = await hashFor(doc, key)
      if (version !== revision || key !== session || busy) return
      await copy(
        fullURL(hash),
        `${mode === 'view' ? 'View' : 'Edit'} link copied`
      )
    } catch (error) {
      flash('Could not create link: ' + error.message)
    }
  }
  function allowPlain(action) {
    return (
      protection === 'plain' ||
      (protection === 'unlocked' &&
        confirm(
          `${action} decrypted content? The copied or downloaded text will not be encrypted.`
        ))
    )
  }
  function download(type) {
    if (busy || !state || !allowPlain('Export')) return
    let content = plainText(capture()),
      mime = 'text/plain;charset=utf-8'
    if (type === 'html') {
      const doc = document.implementation.createHTMLDocument(document.title)
      const charset = doc.createElement('meta')
      charset.setAttribute('charset', 'utf-8')
      doc.head.prepend(charset)
      const meta = doc.createElement('meta')
      meta.name = 'viewport'
      meta.content = 'width=device-width, initial-scale=1'
      doc.head.append(meta)
      const style = doc.createElement('style')
      style.textContent =
        'body{margin:0;padding:2rem;font:15px/1.65 monospace;background:' +
        getComputedStyle(document.documentElement).getPropertyValue('--bg') +
        ';color:' +
        getComputedStyle(document.documentElement).getPropertyValue('--text') +
        '}pre{white-space:pre-wrap;overflow-wrap:anywhere}'
      doc.head.append(style)
      const pre = doc.createElement('pre')
      pre.textContent = content
      pre.style.cssText = state.type === 'note' ? safeStyle(legacyStyle) : ''
      doc.body.append(pre)
      content = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML
      mime = 'text/html;charset=utf-8'
    }
    const url = URL.createObjectURL(new Blob([content], { type: mime })),
      anchor = document.createElement('a')
    anchor.href = url
    anchor.download = document.title.replace(/[<>:"/\\|?*]/g, '_') + '.' + type
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function undo(redo = false) {
    if (busy || !state || state.mode === 'view') return
    at = Math.max(0, Math.min(undoHistory.length - 1, at + (redo ? 1 : -1)))
    state.data = undoHistory[at]
    if (state.type === 'note') editor.value = state.data
    else render()
    save()
  }
  toggle.addEventListener('click', () =>
    setDrawer(drawer.classList.contains('collapsed'))
  )
  document.addEventListener('keydown', (event) => {
    if (
      (event.ctrlKey || event.metaKey) &&
      ['KeyZ', 'KeyY'].includes(event.code) &&
      state?.type !== 'note' &&
      !$('vaultDialog').open &&
      !$('copyFallback').open
    ) {
      event.preventDefault()
      undo(event.shiftKey || event.code === 'KeyY')
    }
    if ((event.ctrlKey || event.metaKey) && event.code === 'Backslash') {
      event.preventDefault()
      setDrawer(drawer.classList.contains('collapsed'))
    }
    if (event.key === 'Escape' && !drawer.classList.contains('collapsed'))
      setDrawer(false)
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS') {
      event.preventDefault()
      download('html')
    }
  })
  editor.addEventListener('input', changed)
  editor.addEventListener('blur', () => {
    if (!busy && state?.mode !== 'view') save()
  })
  editor.addEventListener('keydown', (event) => {
    if (
      (event.ctrlKey || event.metaKey) &&
      ['KeyZ', 'KeyY'].includes(event.code)
    ) {
      event.preventDefault()
      undo(event.shiftKey || event.code === 'KeyY')
    }
  })
  editor.addEventListener('beforeinput', (event) => {
    if (busy || state?.mode === 'view' || protection === 'locked')
      event.preventDefault()
    if (['historyUndo', 'historyRedo'].includes(event.inputType)) {
      event.preventDefault()
      undo(event.inputType === 'historyRedo')
    }
  })
  document
    .querySelectorAll('button[data-workspace]')
    .forEach((button) =>
      button.addEventListener('click', () =>
        switchWorkspace(button.dataset.workspace)
      )
    )
  $('copyEditUrl').addEventListener('click', () => share('edit'))
  $('copyViewUrl').addEventListener('click', () => share('view'))
  for (const id of ['copyCleanText', 'copyCleanPrompt'])
    $(id).addEventListener('click', () => {
      if (!busy && state && allowPlain('Copy'))
        copy(Scratchpad.cleanPrompt(plainText(capture())), 'Text copied')
    })
  document.querySelectorAll('[data-tpl]').forEach((button) =>
    button.addEventListener('click', () => {
      if (busy || state?.mode === 'view' || state?.type !== 'note') return
      record(editor.value)
      editor.value =
        (editor.value ? editor.value + '\n\n' : '') +
        Scratchpad.TEMPLATES[button.dataset.tpl]
      changed()
      save()
      flash('Template inserted')
    })
  )
  document.querySelectorAll('[data-tx]').forEach((button) =>
    button.addEventListener('click', () => {
      if (busy || state?.mode === 'view' || state?.type !== 'note') return
      if (
        button.dataset.tx === 'clear' &&
        editor.value &&
        !confirm('Clear this pad? You can undo this change.')
      )
        return
      try {
        if (button.dataset.tx === 'undo') undo()
        else {
          record(editor.value)
          editor.value = Scratchpad.applyTextAction(
            editor.value,
            button.dataset.tx
          )
          changed()
          save()
        }
        flash('Applied')
      } catch (error) {
        flash('Invalid input: ' + error.message)
      }
    })
  )
  document.querySelectorAll('[data-theme-val]').forEach((button) =>
    button.addEventListener('click', () => {
      if (
        busy ||
        !state ||
        !Scratchpad.THEMES.includes(button.dataset.themeVal)
      )
        return
      state = capture()
      state.theme = button.dataset.themeVal
      render()
      save()
      flash('Theme saved')
    })
  )
  $('view-mode').addEventListener('change', (event) => {
    if (busy || !state) return
    state = capture(event.target.checked ? 'view' : 'edit')
    render()
    save(true)
  })
  $('cloneEditBtn').addEventListener('click', () => {
    if (busy || !state) return
    state = capture('edit')
    render()
    save(true)
    if (state.type === 'note') editor.focus()
    flash('Switched to Edit')
  })
  $('save-as-text').addEventListener('click', () => download('txt'))
  $('save-as-html').addEventListener('click', () => download('html'))
  $('vaultProtect').addEventListener('click', () => {
    if (!busy && protection === 'plain') $('vaultDialog').showModal()
  })
  $('vaultSubmit').addEventListener('click', protect)
  $('vaultCancel').addEventListener('click', () => {
    if (busy) return
    $('vaultPassphrase').value = ''
    $('vaultConfirm').value = ''
    $('vaultDialog').close()
  })
  $('vaultDialog').addEventListener('cancel', (event) => {
    if (busy) event.preventDefault()
    else {
      $('vaultPassphrase').value = ''
      $('vaultConfirm').value = ''
    }
  })
  $('vaultUnlock').addEventListener('click', unlock)
  $('vaultLock').addEventListener('click', lock)
  $('vaultRemove').addEventListener('click', removeProtection)
  addEventListener('hashchange', () => extras?.guardNavigation(load))
  addEventListener('popstate', () => extras?.guardNavigation(load))
  addEventListener('pagehide', () => {
    if (protection !== 'plain') {
      ++revision
      clearTimeout(timer)
      scrub()
      protection = 'locked'
      lockedHash = location.hash
      busy = false
      controls()
    }
  })
  addEventListener('pageshow', (event) => {
    if (event.persisted && protection !== 'plain') load()
  })
  if (
    !globalThis.HashStandaloneExport &&
    !globalThis.HashPadHost?.desktop &&
    'serviceWorker' in navigator &&
    ['http:', 'https:'].includes(location.protocol)
  )
    navigator.serviceWorker
      .register('sw.js')
      .catch(() => flash('Offline cache unavailable.'))
  extras = HashExtras.create({
    copy,
    get: () => (state ? capture() : null),
    wire: () => (state ? wire(capture()) : null),
    bundle: () => bundle,
    protected: () => protection !== 'plain',
    locked: () => protection === 'locked',
    busy: () => busy,
    revision: () => revision,
    link: currentLink,
    replace: replaceActive,
    add: newNote,
    activate: activateNote,
    remove: removeNote,
    rename: (name) => {
      if (bundle && state?.mode === 'edit' && !busy) {
        bundle.notes[bundle.active].title = name.slice(0, 120)
        render()
        save()
      }
    },
    switch: switchWorkspace,
    notify: flash,
    drawer: setDrawer,
    wipe: wipeActive,
    save,
    allowPlain,
    load,
    commit,
    undo
  })
  if (globalThis.HashPadHost?.desktop)
    Object.defineProperty(globalThis, 'HashPadDesktopHasWork', {
      value: () =>
        Boolean(
          busy ||
            protection !== 'plain' ||
            state?.data ||
            bundle?.notes.length > 1 ||
            bundle?.notes.some((note) => note.data)
        )
    })
  load()
})()
