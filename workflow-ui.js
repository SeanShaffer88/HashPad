/* The host owns state/Vault; this adapter only reviews and copies active text. */
;(() => {
  function create(host) {
    const el = (tag, text) => {
      const n = document.createElement(tag)
      if (text !== undefined) n.textContent = text
      return n
    }
    const section = el('section')
    section.className = 'toolkit-section'
    section.append(el('span', 'Workflow & Capture'))
    section.firstChild.className = 'section-label'
    document.querySelector('#drawer .drawer-footer').before(section)
    function button(label, fn, parent = section) {
      const b = el('button', label)
      b.className = 'tool-btn'
      b.dataset.extraAction = ''
      b.onclick = () =>
        Promise.resolve()
          .then(fn)
          .catch((e) => host.notify(e.message))
      parent.append(b)
      return b
    }
    const active = () => {
      const doc = host.get()
      if (!doc || host.locked() || host.busy())
        throw Error('Unlock this workspace before using workflow tools.')
      return doc
    }
    async function copyAsWfbp() {
      const doc = active(),
        text = HashWorkflow.toWfbp(doc)
      if (host.allowPlain('Copy WFBP'))
        await host.copy(text, 'WFBP copied for your coding agent.')
    }
    function dialog(title) {
      const d = el('dialog')
      d.className = 'toolkit-dialog'
      d.setAttribute('aria-label', title)
      d.append(el('h2', title))
      button('Close', () => d.close(), d)
      d.onclose = () => {
        d.querySelectorAll('input,textarea').forEach((n) => (n.value = ''))
        d.remove()
      }
      document.body.append(d)
      return d
    }
    function input(d, label, value, multi = false) {
      const l = el('label', label),
        f = el(multi ? 'textarea' : 'input')
      f.value = value
      f.setAttribute('aria-label', label)
      l.append(f)
      d.append(l)
      return f
    }
    function handoff() {
      const doc = active(),
        d = dialog('Agent Handoff'),
        note = el(
          'p',
          'Active note only. Review the blueprint, then copy it into your agent. Nothing is sent automatically.'
        )
      d.append(note)
      const fields = {
        title: input(
          d,
          'Blueprint Title',
          doc.data.split('\n')[0].replace(/^#+\s*/, '')
        ),
        goal: input(
          d,
          'Goal',
          'Implement the requirements described in the source material.',
          true
        ),
        context: input(
          d,
          'Context',
          `Source: HashPad ${doc.type} view. Review source material before acting.`,
          true
        ),
        constraints: input(
          d,
          'Constraints',
          '- Preserve unrelated work.\n- Record assumptions and unresolved questions.',
          true
        ),
        output: input(
          d,
          'Output Format',
          'Provide the changed files, explain decisions, and report verification.',
          true
        ),
        verification: input(
          d,
          'Verification',
          'Run appropriate checks; report actual results and checks not performed.',
          true
        )
      }
      const preview = input(d, 'WFBP Preview', '', true)
      preview.readOnly = true
      function render() {
        preview.value = HashWorkflow.toWfbp(
          doc,
          Object.fromEntries(
            Object.entries(fields).map(([key, f]) => [key, f.value])
          )
        )
      }
      for (const f of Object.values(fields))
        f.addEventListener('input', () => {
          try {
            render()
          } catch (e) {
            preview.value = ''
            host.notify(e.message)
          }
        })
      button(
        'Copy Reviewed WFBP',
        async () => {
          const current = active()
          if (current.data !== doc.data || current.type !== doc.type)
            throw Error(
              'The note changed. Reopen Agent Handoff to use the latest text.'
            )
          render()
          if (host.allowPlain('Copy WFBP'))
            await host.copy(preview.value, 'Reviewed WFBP copied.')
        },
        d
      )
      render()
      d.showModal()
    }
    function clipper() {
      active()
      const d = dialog('Browser Clipper')
      d.append(
        el(
          'p',
          'Capture selected visible text or selected HTTP(S) links on demand. No form fields, cookies, storage or background uploads. Clips stay plaintext until protected in HashPad.'
        )
      )
      const target = input(d, 'HashPad Destination', HashWorkflow.PUBLIC_URL),
        links = el('div'),
        code = input(d, 'Bookmarklet Code', '', true)
      code.readOnly = true
      d.append(links)
      function draw() {
        const base = HashWorkflow.shareBase(target.value)
        links.replaceChildren()
        for (const [kind, label] of [
          ['text', 'Clip Selection To HashPad'],
          ['links', 'Clip Selected Links To HashPad']
        ]) {
          const a = el('a', label)
          a.href = HashClipper.bookmarklet(kind, base)
          a.className = 'tool-btn'
          a.draggable = true
          a.title = 'Drag this link to your bookmarks toolbar'
          a.onclick = (e) => {
            e.preventDefault()
            host.notify(
              'Drag the link to your bookmarks toolbar, then use it on another page.'
            )
          }
          links.append(a)
        }
        code.value = HashClipper.bookmarklet('text', base)
      }
      button('Update Destination', draw, d)
      button(
        'Copy Selection Bookmarklet',
        async () => {
          draw()
          await host.copy(code.value, 'Bookmarklet code copied.')
        },
        d
      )
      button(
        'Download Userscript',
        () => {
          draw()
          host.download(
            HashClipper.userscript(target.value),
            'hashpad-clipper.user.js',
            'text/javascript;charset=utf-8'
          )
        },
        d
      )
      const install = el('a', 'Install Default Userscript')
      install.href = new URL(
        'hashpad-clipper.user.js',
        HashWorkflow.PUBLIC_URL
      ).href
      install.target = '_blank'
      install.rel = 'noopener noreferrer'
      d.append(
        install,
        el(
          'p',
          'Bookmarklet: drag a link above to the bookmarks toolbar. Userscript: install using Violentmonkey or Tampermonkey; two menu actions appear. Some sites block bookmarklets with CSP. Use the userscript there. Neither installs automatically.'
        )
      )
      draw()
      d.showModal()
    }
    button('Copy As WFBP', copyAsWfbp)
    button('Agent Handoff…', handoff)
    button('Browser Clipper…', clipper)
    const native = el('a', 'Windows Tray Companion Guide')
    native.href =
      'https://github.com/SeanShaffer88/textarea/blob/master/desktop/README.md'
    native.target = '_blank'
    native.rel = 'noopener noreferrer'
    section.append(native)
    return {
      commands: [
        { label: 'Copy As WFBP', run: copyAsWfbp },
        { label: 'Agent Handoff', run: handoff },
        { label: 'Browser Clipper', run: clipper }
      ]
    }
  }
  globalThis.WorkflowUI = { create }
})()
