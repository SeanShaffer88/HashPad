/* Browser adapters: user-requested persistence, commands, QR and portability. */
;(() => {
  const $ = (id) => document.getElementById(id),
    el = (tag, text, cls) => {
      const n = document.createElement(tag)
      if (text !== undefined) n.textContent = text
      if (cls) n.className = cls
      return n
    }
  function database() {
    return new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(Error('Local snapshots are unavailable in this browser.'))
        return
      }
      const req = indexedDB.open('hashpad-snapshots', 1)
      req.onupgradeneeded = () =>
        req.result.createObjectStore('snapshots', { keyPath: 'id' })
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(Error('Could not open local snapshots.'))
      req.onblocked = () =>
        reject(Error('Snapshot database is blocked by another tab.'))
    })
  }
  async function store(action, value) {
    const db = await database()
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(
            'snapshots',
            action === 'list' ? 'readonly' : 'readwrite'
          ),
          table = tx.objectStore('snapshots')
        let req
        if (action === 'list') req = table.getAll()
        else if (action === 'put') req = table.put(value)
        else req = table.delete(value)
        let result
        req.onsuccess = () => (result = req.result)
        tx.oncomplete = () => resolve(result)
        tx.onerror = () =>
          reject(Error('Snapshot storage failed or quota is full.'))
        tx.onabort = () => reject(Error('Snapshot storage was cancelled.'))
      })
    } finally {
      db.close()
    }
  }
  const labels = {
    note: 'Note',
    diff: 'Diff',
    calc: 'Calc',
    board: 'Board',
    grid: 'Grid',
    regex: 'Regex',
    slides: 'Slides',
    diagram: 'Diagram',
    markdown: 'Markdown',
    json: 'JSON',
    outline: 'Outline',
    chart: 'Chart'
  }
  function download(content, name, type) {
    const url = URL.createObjectURL(new Blob([content], { type })),
      a = el('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function create(host) {
    let latestHash = location.hash,
      identity = '',
      peer = null,
      channel = null,
      epoch = 0,
      stream = null,
      raf = 0,
      scanned = '',
      navigating = false,
      activeInput = null
    const tabId =
        globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random(),
      favorites = new Set()
    try {
      for (const key of JSON.parse(
        localStorage.getItem('hashpad-command-favorites') || '[]'
      ))
        if (typeof key === 'string') favorites.add(key)
    } catch {}
    function action(label, fn, parent, mutates = false) {
      const b = el('button', label, 'tool-btn')
      b.dataset.extraAction = ''
      if (mutates) b.dataset.mutates = ''
      b.onclick = () =>
        Promise.resolve()
          .then(fn)
          .catch((e) => host.notify(e.message))
      parent?.append(b)
      return b
    }
    function section(label) {
      const s = el('section', undefined, 'toolkit-section')
      s.append(el('span', label, 'section-label'))
      $('drawer')
        .querySelector('.drawer-inner')
        .insertBefore(s, $('drawer').querySelector('.drawer-footer'))
      return s
    }
    function dialog(title) {
      const d = el('dialog', undefined, 'toolkit-dialog')
      const h = el('h2', title)
      d.setAttribute('aria-label', title)
      d.append(h)
      action('Close', () => d.close(), d)
      document.body.append(d)
      d.onclose = () => {
        d.querySelectorAll('textarea,input').forEach((n) => (n.value = ''))
        d.remove()
        d.cleanup?.()
        activeInput = null
      }
      return d
    }
    function open(d) {
      if (!d.open) d.showModal()
    }
    function out(parent, text) {
      const pre = el('pre', text, 'toolkit-output')
      parent.append(pre)
      return pre
    }
    function getText() {
      const doc = host.get()
      if (!doc) throw Error('Unlock this workspace first.')
      return doc.data
    }
    function textInput(parent, label, value = '', multi = false) {
      const l = el('label', label),
        f = el(multi ? 'textarea' : 'input')
      f.value = value
      f.setAttribute('aria-label', label)
      l.append(f)
      parent.append(l)
      return f
    }
    async function copyPlain(text) {
      if (!host.allowPlain('Copy')) return
      await navigator.clipboard.writeText(text)
      host.notify('Copied')
    }
    const workspace = $('workspaceSegments'),
      tabs = el('div', undefined, 'note-tabs'),
      canvas = el('select')
    canvas.className = 'canvas-select'
    canvas.setAttribute('aria-label', 'Canvas View')
    for (const [key, name] of Object.entries(labels)) {
      const option = el('option', name)
      option.value = key
      canvas.append(option)
    }
    workspace.after(tabs, canvas)
    canvas.onchange = () => host.switch(canvas.value)
    const tabActions = el('div', undefined, 'toolkit-row')
    canvas.after(tabActions)
    action('+ Note', () => host.add(), tabActions, true)
    action(
      'Rename',
      () => {
        const name = prompt(
          'Note title',
          host.bundle()?.notes[host.bundle().active].title || 'Note'
        )
        if (name !== null) host.rename(name)
      },
      tabActions,
      true
    )
    action(
      'Delete Note',
      () => {
        if (confirm('Delete the active note? Other notes remain.'))
          host.remove()
      },
      tabActions,
      true
    )
    const commandsSection = section('Commands'),
      searchButton = action(
        'Commands · Ctrl+K',
        () => palette(),
        commandsSection
      )
    tabActions.after(commandsSection)
    const recovery = section('Local Recovery'),
      overflow = el(
        'p',
        'Long URL: save a local snapshot or download standalone HTML before sharing.',
        'overflow-offer'
      )
    overflow.hidden = true
    recovery.append(overflow)
    action('Save Local Snapshot', saveSnapshot, recovery)
    action('Download Standalone HTML', standalone, recovery)
    const recent = el('details')
    recent.append(el('summary', 'Recent / Pinned'))
    const recentList = el('div')
    recent.append(recentList)
    recent.ontoggle = () => {
      if (recent.open) listSnapshots()
    }
    recovery.append(recent)
    const share = section('Share Tools')
    action('Preview Shared Bundle', sharePreview, share)
    action('HashBeam · QR Generate / Scan', beam, share)
    action('Copy Decrypted & Wipe Active', host.wipe, share, true)
    action('Set Advisory Expiry', setExpiry, share, true)
    const expiry = el('p', undefined, 'hint')
    expiry.hidden = true
    share.append(expiry)
    action('Compare Clipboard / Link', () => compareInput(), share)
    const peerButton = action('Compare Other Tab', () => requestPeer(), share)
    peerButton.hidden = true
    function setExpiry() {
      if (host.get()?.type !== 'note')
        throw Error('Switch to Note view to set an advisory expiry.')
      const input = prompt(
        'Advisory expiry (ISO date). This cannot revoke a link or prevent access.',
        new Date(Date.now() + 86400000).toISOString()
      )
      if (!input) return
      const iso = HashTools.time(input).iso
      host.replace(
        getText()
          .replace(/^# expiry-hint:.*(?:\r?\n)?/gm, '')
          .trimEnd() +
          '\n# expiry-hint: ' +
          iso
      )
      host.notify(
        'Expiry hint saved. It does not enforce deletion or access limits.'
      )
    }
    const tools = section('Text Workbench')
    const workflow = WorkflowUI.create({...host,download})
    for (const name of [
      'Transform Recipe',
      'Template Builder',
      'URL Inspector',
      'Config Inspector',
      'Unicode Inspector',
      'Date / Time',
      'Hash / UUID',
      'JWT Inspector',
      'Text Analysis'
    ])
      action(name, () => workbench(name), tools)
    async function saveSnapshot() {
      const doc = host.get()
      if (!doc) throw Error('Unlock before saving a snapshot.')
      const url = await host.link()
      const protectedNote = host.protected()
      if (
        !protectedNote &&
        !confirm(
          'Save this unencrypted workspace in this browser? Local snapshots remain until you delete them.'
        )
      )
        return
      const all = await store('list')
      if (all.length >= 100)
        throw Error(
          'Snapshot limit: delete an older snapshot first (100 maximum).'
        )
      if (new TextEncoder().encode(url).length > 2000000)
        throw Error('Snapshot is too large. Export standalone HTML instead.')
      await store('put', {
        id:
          globalThis.crypto?.randomUUID?.() ||
          String(Date.now()) + Math.random(),
        time: Date.now(),
        title: protectedNote
          ? 'Protected Workspace'
          : (
              host.bundle()?.notes[host.bundle().active].title ||
              doc.data.split('\n')[0] ||
              'Untitled'
            ).slice(0, 120),
        url,
        pinned: false,
        protected: protectedNote
      })
      host.notify('Local snapshot saved.')
      await listSnapshots()
    }
    async function listSnapshots() {
      try {
        const items = await store('list')
        recentList.replaceChildren()
        for (const item of items.sort(
          (a, b) => Number(b.pinned) - Number(a.pinned) || b.time - a.time
        )) {
          const row = el('div', undefined, 'snapshot-row')
          row.append(
            el(
              'span',
              item.title + ' · ' + new Date(item.time).toLocaleString()
            )
          )
          action(
            'Open',
            () => {
              if (
                confirm(
                  'Open this snapshot? The current workspace remains available through its link.'
                )
              )
                importLink(item.url)
            },
            row
          )
          action(
            item.pinned ? 'Unpin' : 'Pin',
            async () => {
              item.pinned = !item.pinned
              await store('put', item)
              listSnapshots()
            },
            row
          )
          action(
            'Delete',
            async () => {
              if (confirm('Delete this local snapshot?')) {
                await store('delete', item.id)
                listSnapshots()
              }
            },
            row
          )
          recentList.append(row)
        }
        if (!items.length) recentList.append(el('p', 'No local snapshots.'))
      } catch (e) {
        recentList.textContent = e.message
      }
    }
    async function standalone() {
      const url = await host.link()
      const hash = new URL(url).hash
      const shell = globalThis.HashStandalone
      if (!shell)
        throw Error('Standalone shell is unavailable. Refresh the app.')
      const doc = new DOMParser().parseFromString(shell, 'text/html')
      doc.getElementById('export-state').textContent =
        `globalThis.HashPadHost={shareBaseURL:${JSON.stringify(['http:','https:'].includes(new URL(url).protocol)?HashWorkflow.shareBase(url):HashWorkflow.PUBLIC_URL)}};globalThis.HashStandaloneExport=true;if(!location.hash)history.replaceState(null,'',${JSON.stringify(hash)});`
      download(
        '<!DOCTYPE html>\n' + doc.documentElement.outerHTML,
        'HashPad-standalone.html',
        'text/html;charset=utf-8'
      )
      host.notify(
        host.protected()
          ? 'Encrypted standalone exported. Passphrase still required.'
          : 'Standalone exported. It contains the complete workspace.'
      )
    }
    async function sharePreview() {
      const url = await host.link(),
        doc = host.wire(),
        d = dialog('Share Preview')
      d.append(
        el(
          'p',
          `${doc?.v === 3 ? doc.data.notes.length : 1} note(s) · ${doc?.mode || 'locked'} · ${host.protected() ? 'Encrypted' : 'Unencrypted'} · ${url.length.toLocaleString()} URL characters`
        )
      )
      if (!host.protected()) {
        const names =
          doc?.v === 3 ? doc.data.notes.map((n) => n.title) : ['Active Note']
        out(d, names.join('\n'))
      }
      d.append(
        el(
          'p',
          'The link includes every bundled note. Read-only is a viewing preference; recipients can clone and edit.'
        )
      )
      out(
        d,
        `${new TextEncoder().encode(Workspace.encodeDocument(doc)).length.toLocaleString()} UTF-8 payload bytes → ${new URL(url).hash.length.toLocaleString()} encoded hash characters. ${host.protected() ? 'Encryption adds salt, IV and authentication overhead.' : 'Raw-deflate compression, URL-safe Base64.'}`
      )
      action(
        'Copy Bundle Link',
        async () => {
          await navigator.clipboard.writeText(url)
          host.notify('Bundle link copied')
        },
        d
      )
      open(d)
    }
    function palette() {
      const d = dialog('Commands'),
        input = textInput(d, 'Find Command'),
        list = el('div', undefined, 'command-list')
      d.classList.add('command-dialog')
      d.append(list)
      const options = []
      options.push(...workflow.commands)
      for (const [type, name] of Object.entries(labels))
        options.push({ label: 'View: ' + name, run: () => host.switch(type) })
      for (const name of Object.keys(HashTools.transforms))
        options.push({
          label: name,
          run: () => workbench('Transform Recipe', [name])
        })
      for (const name of [
        'Transform Recipe',
        'Template Builder',
        'URL Inspector',
        'Config Inspector',
        'Unicode Inspector',
        'Date / Time',
        'Hash / UUID',
        'JWT Inspector',
        'Text Analysis'
      ])
        options.push({ label: name, run: () => workbench(name) })
      options.push(
        { label: 'Save Local Snapshot', run: saveSnapshot },
        { label: 'Download Standalone HTML', run: standalone },
        { label: 'Share Preview', run: sharePreview },
        { label: 'HashBeam QR', run: beam },
        { label: 'New Note', run: () => host.add() },
        { label: 'Copy Decrypted & Wipe Active', run: host.wipe },
        { label: 'Set Advisory Expiry', run: setExpiry },
        { label: 'Compare Clipboard / Link', run: () => compareInput() }
      )
      for (const b of document.querySelectorAll(
        '[data-tpl],#vaultProtect,#vaultLock,#copyEditUrl,#copyViewUrl'
      ))
        options.push({
          label: b.textContent,
          run: () => {
            host.drawer(true)
            b.click()
          }
        })
      let cursor = 0,
        filtered = []
      function draw() {
        list.replaceChildren()
        filtered = options
          .filter((o) =>
            o.label.toLowerCase().includes(input.value.toLowerCase())
          )
          .sort(
            (a, b) =>
              Number(favorites.has(b.label)) - Number(favorites.has(a.label))
          )
        cursor = 0
        for (const option of filtered) {
          const row = el('div', undefined, 'command-item')
          const run = action(
            option.label,
            () => {
              d.close()
              option.run()
            },
            row
          )
          run.dataset.command = ''
          const star = action(
            favorites.has(option.label) ? '★' : '☆',
            () => {
              if (favorites.has(option.label)) favorites.delete(option.label)
              else favorites.add(option.label)
              try {
                localStorage.setItem(
                  'hashpad-command-favorites',
                  JSON.stringify([...favorites])
                )
              } catch {}
              draw()
            },
            row
          )
          star.setAttribute('aria-label', 'Favorite ' + option.label)
          list.append(row)
        }
      }
      input.oninput = draw
      d.onkeydown = (e) => {
        const buttons = [...list.querySelectorAll('[data-command]')]
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          cursor =
            (cursor + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) %
            Math.max(1, buttons.length)
          buttons[cursor]?.focus()
        }
        if (e.key === 'Enter' && e.target === input) {
          e.preventDefault()
          buttons[0]?.click()
        }
      }
      draw()
      open(d)
      input.focus()
    }
    function workbench(name, initial = []) {
      const d = dialog(name),
        source = getText(),
        result = el('textarea')
      result.readOnly = true
      result.setAttribute('aria-label', 'Result Preview')
      let output = '',
        applyAllowed = true,
        previewed = false,
        apply
      const status = el('p', undefined, 'utility-status')
      d.append(status)
      function preview(value) {
        output =
          typeof value === 'string' ? value : JSON.stringify(value, null, 2)
        result.value = output
        previewed = true
        if (apply) apply.disabled = host.get()?.mode === 'view' || !applyAllowed
      }
      const input = textInput(d, 'Input', source, true)
      activeInput = input
      let run
      if (name === 'Transform Recipe') {
        const steps = textInput(
            d,
            'Recipe Steps (one command per line)',
            initial.join('\n'),
            true
          ),
          select = el('select')
        select.setAttribute('aria-label', 'Add Transform')
        for (const key of Object.keys(HashTools.transforms))
          select.append(el('option', key))
        d.append(select)
        action(
          'Add Step',
          () => {
            steps.value += (steps.value ? '\n' : '') + select.value
            previewed = false
            if (apply) apply.disabled = true
          },
          d
        )
        run = () =>
          preview(
            HashTools.recipe(
              input.value,
              steps.value.split('\n').filter(Boolean)
            )
          )
      }
      if (name === 'Template Builder') {
        const values = el('div')
        d.append(values)
        const fields = new Map()
        function fieldsFor() {
          values.replaceChildren()
          fields.clear()
          for (const key of HashTools.template(input.value, {}).names)
            fields.set(key, textInput(values, key))
        }
        fieldsFor()
        input.onchange = fieldsFor
        run = () => {
          const data = Object.fromEntries(
              [...fields].map(([k, f]) => [k, f.value])
            ),
            rendered = HashTools.template(input.value, data)
          if (rendered.missing.length)
            throw Error('Required: ' + rendered.missing.join(', '))
          preview(rendered.text)
        }
      }
      if (name === 'URL Inspector') {
        const query = textInput(d, 'Query Parameters (JSON Pairs)', '[]', true)
        run = () => {
          const data = HashTools.inspectURL(input.value)
          query.value = JSON.stringify(data.query, null, 2)
          preview(data)
        }
        action(
          'Preview Query Edits',
          () => {
            const url = new URL(input.value.trim()),
              pairs = HashTools.json(query.value)
            if (
              !Array.isArray(pairs) ||
              !pairs.every((p) => Array.isArray(p) && p.length === 2)
            )
              throw Error('Use [[key,value], ...].')
            url.search = new URLSearchParams(pairs).toString()
            preview(url.href)
          },
          d
        )
        action(
          'Preview Tracking Removal',
          () => preview(HashTools.cleanURLs(input.value)),
          d
        )
      }
      if (name === 'Config Inspector') {
        const other = textInput(d, 'Compare Config (Optional)', '', true)
        run = () => {
          const parsed = HashTools.config(input.value)
          preview({
            ...parsed,
            comparison: other.value
              ? HashTools.config(other.value).entries.map((row) => ({
                  ...row,
                  before: parsed.entries.find((e) => e.key === row.key)?.value
                }))
              : []
          })
        }
        action(
          'Preview Redacted Share Copy',
          () => preview(HashTools.redact(input.value)),
          d
        )
      }
      if (name === 'Unicode Inspector') {
        run = () => preview(HashTools.unicode(input.value))
      }
      if (name === 'Date / Time') {
        const zone = textInput(d, 'Time Zone', 'UTC'),
          second = textInput(d, 'Second ISO Date (Optional)'),
          duration = textInput(d, 'Duration To Add (seconds)', '0')
        run = () => {
          const first = HashTools.time(input.value, zone.value),
            seconds = Number(duration.value)
          if (!Number.isFinite(seconds))
            throw Error('Duration must be numeric seconds.')
          preview({
            ...first,
            plusDuration: new Date(
              first.unixMilliseconds + seconds * 1000
            ).toISOString(),
            differenceSeconds: second.value
              ? (HashTools.time(second.value).unixMilliseconds -
                  first.unixMilliseconds) /
                1000
              : null
          })
        }
      }
      if (name === 'Hash / UUID') {
        run = async () => preview(await HashTools.sha256(input.value))
        action('Generate UUID', () => preview(crypto.randomUUID()), d)
        const file = textInput(d, 'Hash Local File')
        file.type = 'file'
        file.onchange = async () => {
          try {
            if (file.files[0].size > 20000000) throw Error('File limit: 20 MB.')
            preview(await HashTools.sha256(await file.files[0].arrayBuffer()))
          } catch (e) {
            status.textContent = e.message
          }
        }
      }
      if (name === 'JWT Inspector') {
        applyAllowed = false
        run = () => preview(HashTools.token(input.value))
        d.append(
          el(
            'p',
            'Signature NOT VERIFIED. Decoding does not establish identity or authenticity.'
          )
        )
      }
      if (name === 'Text Analysis') {
        const filter = textInput(d, 'Keep Lines Containing (Optional)')
        run = () => preview(HashTools.textStats(input.value))
        action(
          'Preview Filtered Lines',
          () => {
            applyAllowed = true
            preview(
              input.value
                .split(/\r?\n/)
                .filter((line) => line.includes(filter.value))
                .join('\n')
            )
          },
          d
        )
      }
      action(
        'Preview',
        async () => {
          status.textContent = ''
          try {
            await run()
          } catch (e) {
            status.textContent = e.message
          }
        },
        d
      )
      d.append(result)
      action('Copy Result', () => copyPlain(output), d)
      apply = action(
        'Apply To Active Note',
        () => {
          if (!applyAllowed || !previewed)
            throw Error('Inspector results cannot replace the source.')
          host.replace(output)
          d.close()
        },
        d,
        true
      )
      apply.disabled = true
      d.addEventListener('input', (event) => {
        if (event.target === result) return
        previewed = false
        apply.disabled = true
      })
      open(d)
    }
    function exportSVG(node) {
      const clone = node.cloneNode(true),
        style = getComputedStyle(document.documentElement)
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      clone.setAttribute(
        'style',
        `--bg:${style.getPropertyValue('--bg')};--text:${style.getPropertyValue('--text')};--accent:${style.getPropertyValue('--accent')};color:${style.getPropertyValue('--text')}`
      )
      download(
        new XMLSerializer().serializeToString(clone),
        'HashPad-diagram.svg',
        'image/svg+xml'
      )
    }
    function stopCamera() {
      cancelAnimationFrame(raf)
      raf = 0
      if (stream) for (const track of stream.getTracks()) track.stop()
      stream = null
    }
    async function beam() {
      const url = await host.link()
      const d = dialog('HashBeam'),
        status = el('p'),
        canvas = el('canvas', undefined, 'qr-preview'),
        video = el('video', undefined, 'camera-preview')
      d.cleanup = () => {
        ++epoch
        stopCamera()
      }
      video.playsInline = true
      video.muted = true
      d.append(status, canvas, video)
      try {
        if (new TextEncoder().encode(url).length > 2500)
          throw Error(
            'QR limit: 2,500 UTF-8 bytes. Export standalone HTML for larger notes.'
          )
        const code = qrcodegen.QrCode.encodeText(url, qrcodegen.QrCode.Ecc.LOW),
          scale = 4,
          border = 4
        canvas.width = canvas.height = (code.size + border * 2) * scale
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = '#000'
        for (let y = 0; y < code.size; y++)
          for (let x = 0; x < code.size; x++)
            if (code.getModule(x, y))
              ctx.fillRect(
                (x + border) * scale,
                (y + border) * scale,
                scale,
                scale
              )
        status.textContent = `${url.length} URL characters. Keep quiet border visible. Dense QR codes may need a larger display.`
        action(
          'Download QR PNG',
          () => {
            canvas.toBlob((blob) => {
              if (blob) download(blob, 'HashPad-QR.png', 'image/png')
            })
          },
          d
        )
      } catch (e) {
        canvas.hidden = true
        status.textContent = e.message
      }
      const decoded = textInput(d, 'Decoded Link', '', true)
      decoded.readOnly = true
      function detect(image) {
        const c = el('canvas'),
          ratio = Math.min(
            1,
            1600 /
              Math.max(
                image.width || image.videoWidth,
                image.height || image.videoHeight
              )
          )
        c.width = (image.width || image.videoWidth) * ratio
        c.height = (image.height || image.videoHeight) * ratio
        const ctx = c.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(image, 0, 0, c.width, c.height)
        const data = ctx.getImageData(0, 0, c.width, c.height),
          result = jsQR(data.data, data.width, data.height)
        if (result) {
          scanned = result.data
          decoded.value = scanned
          stopCamera()
          status.textContent =
            'QR decoded. Review the link, then explicitly import it.'
          return true
        }
        return false
      }
      const image = textInput(d, 'Scan QR Image')
      image.type = 'file'
      image.accept = 'image/png,image/jpeg,image/webp'
      image.onchange = async () => {
        try {
          const file = image.files[0]
          if (
            !file ||
            !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
            file.size > 8000000
          )
            throw Error('Use PNG, JPEG or WebP under 8 MB.')
          const bitmap = await createImageBitmap(file)
          try {
            if (bitmap.width * bitmap.height > 20000000)
              throw Error('Image limit: 20 megapixels.')
            if (!detect(bitmap)) throw Error('No QR code found.')
          } finally {
            bitmap.close()
          }
        } catch (e) {
          status.textContent = e.message
        }
      }
      action(
        'Start Camera Scan',
        async () => {
          stopCamera()
          if (!navigator.mediaDevices?.getUserMedia)
            throw Error('Camera needs HTTPS and browser camera support.')
          const owned = ++epoch
          const acquired = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
            audio: false
          })
          if (!d.open || owned !== epoch) {
            for (const track of acquired.getTracks()) track.stop()
            return
          }
          stream = acquired
          video.srcObject = stream
          await video.play()
          function frame() {
            if (!d.open || document.hidden) {
              stopCamera()
              return
            }
            if (video.readyState >= 2 && detect(video)) return
            raf = requestAnimationFrame(frame)
          }
          frame()
        },
        d
      )
      action(
        'Stop Camera',
        () => {
          ++epoch
          stopCamera()
        },
        d
      )
      action(
        'Import Reviewed Link',
        () => {
          importLink(decoded.value)
          d.close()
        },
        d
      )
      open(d)
    }
    function importLink(value) {
      const url = new URL(value, location.href)
      if (
        !['https:', 'http:', 'file:'].includes(url.protocol) ||
        !url.hash ||
        url.hash.length > 2000000
      )
        throw Error('Use a HashPad HTTP(S) link with a document fragment.')
      if (url.protocol === 'file:' && location.protocol !== 'file:')
        throw Error('File links cannot be imported here.')
      location.hash = url.hash
    }
    async function activeFromLink(value) {
      const url = new URL(value, location.href)
      if (!['http:', 'https:', 'file:'].includes(url.protocol) || !url.hash)
        throw Error('Use a HashPad URL.')
      let doc
      if (HashVault.isVaultHash(url.hash)) {
        const pass = prompt('Passphrase for comparison link')
        if (!pass) throw Error('Comparison cancelled.')
        doc = (
          await HashVault.unlock(await HashVault.parseEnvelope(url.hash), pass)
        ).document
      } else
        doc = Workspace.decodeDocument(
          await Scratchpad.decompress(url.hash.slice(1), 4000000)
        )
      return doc.v === 3 ? doc.data.notes[doc.data.active].data : doc.data
    }
    function compareInput(value = '') {
      const d = dialog('Compare With Active Note'),
        other = textInput(d, 'Other Text Or HashPad URL', value, true)
      action(
        'Read Clipboard',
        async () => {
          other.value = await navigator.clipboard.readText()
        },
        d
      )
      action(
        'Open Diff',
        async () => {
          let right = other.value
          if (/^(https?:|file:)/.test(right))
            right = await activeFromLink(right)
          host.add('diff', getText() + HashDiff.DELIMITER + right, 'Comparison')
          d.close()
        },
        d,
        true
      )
      open(d)
    }
    async function publish() {
      if (!channel || host.locked() || host.busy()) return
      const hash = location.hash
      const key = host.bundle()?.id || identity
      if (!identity) identity = await HashTools.sha256(hash || '#empty')
      if (hash !== location.hash) return
      channel.postMessage({
        kind: 'revision',
        id: tabId,
        key: key || identity,
        digest: await HashTools.sha256(hash)
      })
    }
    function requestPeer() {
      if (!peer || !channel) {
        host.notify('No conflicting tab detected.')
        return
      }
      channel.postMessage({
        kind: 'request',
        id: tabId,
        to: peer.id,
        key: peer.key
      })
      host.notify('Comparison requested. Approve sharing in the other tab.')
    }
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('hashpad-divergence-v1')
      channel.onmessage = async (e) => {
        const message = e.data
        if (
          !message ||
          message.id === tabId ||
          typeof message.id !== 'string' ||
          message.id.length > 80 ||
          host.locked()
        )
          return
        const key = host.bundle()?.id || identity
        if (
          message.kind === 'revision' &&
          message.key === key &&
          message.digest !== (await HashTools.sha256(location.hash))
        ) {
          peer = { id: message.id, key }
          peerButton.hidden = false
          host.notify(
            'Another tab has a different version. Compare Other Tab keeps your draft.'
          )
        }
        if (
          message.kind === 'request' &&
          message.to === tabId &&
          message.key === key &&
          confirm(
            'Another HashPad tab requests your current workspace link for comparison. Share it?'
          )
        )
          channel.postMessage({
            kind: 'source',
            id: tabId,
            to: message.id,
            url: await host.link()
          })
        if (
          message.kind === 'source' &&
          message.to === tabId &&
          message.id === peer?.id &&
          typeof message.url === 'string' &&
          message.url.length <= 2000000
        )
          compareInput(message.url)
      }
    }
    function updated() {
      latestHash = location.hash
      overflow.hidden = location.href.length < 6000
      clearTimeout(updated.timer)
      updated.timer = setTimeout(() => publish().catch(() => {}), 200)
    }
    async function guardNavigation(load) {
      if (navigating) return
      navigating = true
      try {
        const target = location.hash
        if (
          peer &&
          latestHash &&
          target !== latestHash &&
          host.get() &&
          host.revision() > 1
        ) {
          const d = dialog('Link Divergence'),
            old = latestHash
          d.append(
            el(
              'p',
              'A different link was opened. Keep this draft, compare it, or explicitly open the incoming link.'
            )
          )
          history.replaceState(null, '', old)
          action('Keep Current Draft', () => d.close(), d)
          action(
            'Compare Incoming Link',
            () => {
              compareInput(new URL(target, location.href).href)
              d.close()
            },
            d
          )
          action(
            'Open Incoming Link',
            () => {
              history.replaceState(null, '', target)
              d.close()
              load()
            },
            d
          )
          open(d)
        } else load()
      } finally {
        queueMicrotask(() => (navigating = false))
      }
    }
    function render() {
      const doc = host.get()
      const hint = doc?.data.match(/^# expiry-hint:\s*(.+)$/m),
        date = hint ? Date.parse(hint[1]) : NaN
      expiry.hidden = !hint
      expiry.textContent = hint
        ? `${Number.isFinite(date) && date < Date.now() ? 'Expired' : 'Expiry'} hint: ${hint[1]}. Advisory only; access is not restricted.`
        : ''
      tabs.replaceChildren()
      const bundle = host.bundle()
      if (bundle)
        bundle.notes.forEach((note, index) => {
          const b = action(note.title, () => host.activate(index), tabs)
          b.setAttribute('aria-pressed', String(index === bundle.active))
        })
      canvas.value = doc?.type || 'note'
      for (const button of document.querySelectorAll('[data-extra-action]'))
        button.disabled =
          host.busy() ||
          host.locked() ||
          (button.hasAttribute('data-mutates') && doc?.mode === 'view')
      canvas.disabled = host.busy() || host.locked()
    }
    function scrub() {
      ++epoch
      stopCamera()
      for (const d of document.querySelectorAll('.toolkit-dialog')) d.close()
      tabs.replaceChildren()
      scanned = ''
      identity = ''
      peer = null
      peerButton.hidden = true
    }
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault()
        if (!host.locked() && !host.busy()) palette()
      }
    })
    addEventListener('focus', () => publish().catch(() => {}))
    addEventListener('pagehide', () => {
      ++epoch
      stopCamera()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        ++epoch
        stopCamera()
      }
    })
    return { render, updated, scrub, guardNavigation, exportSVG }
  }
  globalThis.HashExtras = { create, store }
})()
