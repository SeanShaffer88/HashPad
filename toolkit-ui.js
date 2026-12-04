/* Derived canvases. Untrusted source is rendered using DOM text nodes only. */
;(() => {
  const el = (tag, text, cls) => {
    const n = document.createElement(tag)
    if (text !== undefined) n.textContent = text
    if (cls) n.className = cls
    return n
  }
  const svg = (tag, attrs = {}) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value)
    return n
  }
  function markdown(source, target) {
    target.replaceChildren()
    let code = false,
      pre,
      list,
      table
    let n = 0
    function inline(text, node) {
      const pattern =
        /\[([^\[\]]+)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>"']+|`([^`]+)`|\*\*([^*]+)\*\*/g
      let at = 0
      for (const match of text.matchAll(pattern)) {
        node.append(document.createTextNode(text.slice(at, match.index)))
        let item
        if (match[1] || /^https?:/.test(match[0])) {
          item = el('a', match[1] || match[0])
          item.href = match[2] || match[0]
          item.target = '_blank'
          item.rel = 'noopener noreferrer'
        } else item = el(match[3] ? 'code' : 'strong', match[3] || match[4])
        node.append(item)
        at = match.index + match[0].length
      }
      node.append(document.createTextNode(text.slice(at)))
    }
    for (const line of source.split(/\r?\n/, 5000)) {
      if (line.startsWith('```')) {
        code = !code
        if (code) {
          pre = el('pre')
          target.append(pre)
        }
        continue
      }
      if (code) {
        pre.append(document.createTextNode(line + '\n'))
        continue
      }
      if (/^\s*\|/.test(line)) {
        if (!table) {
          table = el('table')
          target.append(table)
        }
        if (!/^\s*\|\s*[-:]+/.test(line)) {
          const tr = el('tr')
          for (const cell of line
            .trim()
            .replace(/^\||\|$/g, '')
            .split('|')) {
            const td = el('td')
            inline(cell.trim(), td)
            tr.append(td)
          }
          table.append(tr)
        }
        continue
      }
      table = null
      const heading = line.match(/^(#{1,6})\s+(.+)/),
        bullet = line.match(/^\s*[-*]\s+(.+)/)
      if (bullet) {
        if (!list) {
          list = el('ul')
          target.append(list)
        }
        const li = el('li')
        inline(bullet[1], li)
        list.append(li)
        continue
      }
      list = null
      if (/^---+$/.test(line)) {
        target.append(el('hr'))
        continue
      }
      const node = el(heading ? 'h' + heading[1].length : 'p')
      if (heading) node.id = 'heading-' + n++
      inline(heading ? heading[2] : line, node)
      target.append(node)
    }
  }
  function regexWorker(message) {
    const { pattern, flags, body, replacement } = message
    const regex = new RegExp(pattern, flags),
      matches = []
    let m,
      output = body,
      count = 0
    if (regex.global || regex.sticky) {
      while ((m = regex.exec(body)) && count++ < 1000) {
        matches.push({
          index: m.index,
          text: m[0],
          groups: Array.from(m).slice(1),
          named: m.groups || {}
        })
        if (!m[0]) {
          const cp = body.codePointAt(regex.lastIndex)
          regex.lastIndex += regex.unicode && cp > 65535 ? 2 : 1
        }
      }
    } else if ((m = regex.exec(body)))
      matches.push({
        index: m.index,
        text: m[0],
        groups: Array.from(m).slice(1),
        named: m.groups || {}
      })
    if (replacement !== undefined) {
      if (count >= 1000) throw Error('Replacement match limit reached (1,000).')
      const substitutions = (replacement.match(/\$(?:[&'`]|\d|<)/g) || [])
        .length
      if (
        body.length +
          matches.length * (replacement.length + substitutions * body.length) >
        1000000
      )
        throw Error('Replacement could exceed 1,000,000 characters.')
      regex.lastIndex = 0
      output = body.replace(regex, replacement)
      if (output.length > 1000000) throw Error('Replacement exceeds limit.')
    }
    return { matches, output, limited: count >= 1000 }
  }
  function runRegex(message, timeout = 100) {
    if (
      message.body.length > 200000 ||
      message.pattern.length > 2000 ||
      String(message.replacement || '').length > 20000
    )
      return Promise.reject(
        Error('Regex limits: 200k text, 2k pattern, 20k replacement.')
      )
    const code = `const run=${regexWorker.toString()};postMessage({ready:true});onmessage=e=>{try{postMessage({result:run(e.data)})}catch(error){postMessage({error:error.message})}}`,
      url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })),
      worker = new Worker(url)
    let finish
    const promise = new Promise((resolve, reject) => {
      let timer = setTimeout(
        () => done(Error('Regex worker could not start.')),
        3000
      )
      function done(error, value) {
        clearTimeout(timer)
        worker.terminate()
        URL.revokeObjectURL(url)
        activeWorkers.delete(finish)
        error ? reject(error) : resolve(value)
      }
      finish = () => done(Error('Regex cancelled.'))
      activeWorkers.add(finish)
      worker.onerror = () => done(Error('Regex worker failed.'))
      worker.onmessage = (e) => {
        if (e.data.ready) {
          clearTimeout(timer)
          timer = setTimeout(
            () => done(Error('Regex exceeded execution budget.')),
            timeout
          )
          worker.postMessage(message)
        } else
          e.data.error ? done(Error(e.data.error)) : done(null, e.data.result)
      }
    })
    return promise
  }
  const activeWorkers = new Set()
  function cancelWorkers() {
    for (const stop of [...activeWorkers]) stop()
  }
  function create(host) {
    let source = '',
      view = false,
      root = null,
      cleanup = () => {},
      epoch = 0
    const button = (name, fn, mutates = false) => {
      const b = el('button', name, 'tool-btn')
      b.disabled = mutates && view
      b.onclick = () =>
        Promise.resolve()
          .then(fn)
          .catch((e) => host.notify(e.message))
      return b
    }
    function field(label, value, multi = false) {
      const group = el('label', label, 'module-field'),
        input = el(multi ? 'textarea' : 'input')
      input.value = value
      input.setAttribute('aria-label', label)
      input.readOnly = view
      group.append(input)
      root.append(group)
      return input
    }
    function update(value) {
      if (view) return
      source = value
      host.changed(value)
    }
    function grid() {
      let rows
      try {
        rows = HashTools.csv(source)
      } catch (e) {
        root.append(el('p', e.message))
        return
      }
      const filter = field('Filter Rows', ''),
        stats = el('p', undefined, 'hint'),
        scroll = el('div', undefined, 'grid-scroll'),
        table = el('table')
      scroll.append(table)
      root.append(stats, scroll)
      let asc = true
      filter.readOnly = false
      function draw() {
        table.replaceChildren()
        if (!rows.length) return
        const head = el('tr')
        const width = Math.max(...rows.map((r) => r.length))
        for (let col = 0; col < width; col++) {
          const th = el('th')
          th.append(
            button(rows[0][col] || 'Column ' + (col + 1), () => {
              const rest = rows
                .slice(1)
                .sort(
                  (a, b) =>
                    String(a[col] || '').localeCompare(
                      String(b[col] || ''),
                      undefined,
                      { numeric: true }
                    ) * (asc ? 1 : -1)
                )
              rows = [rows[0], ...rest]
              asc = !asc
              if (!view) update(HashTools.writeCSV(rows))
              draw()
            })
          )
          head.append(th)
        }
        table.append(head)
        let shown = 0
        const sums = Array(width).fill(0),
          counts = Array(width).fill(0)
        for (const [index, row] of rows.entries()) {
          if (
            !index ||
            !row.join(' ').toLowerCase().includes(filter.value.toLowerCase())
          )
            continue
          if (++shown > Math.min(500, Math.max(1, Math.floor(5000 / width))))
            break
          const tr = el('tr')
          for (let col = 0; col < width; col++) {
            const td = el('td'),
              input = el('input')
            input.value = row[col] || ''
            input.readOnly = view
            input.setAttribute(
              'aria-label',
              `Row ${index + 1} Column ${col + 1}`
            )
            input.onchange = () => {
              row[col] = input.value
              update(HashTools.writeCSV(rows))
              draw()
            }
            td.append(input)
            tr.append(td)
            if (input.value.trim() && Number.isFinite(Number(input.value))) {
              sums[col] += Number(input.value)
              counts[col]++
            }
          }
          table.append(tr)
        }
        stats.textContent =
          `${Math.min(shown, Math.min(500, Math.max(1, Math.floor(5000 / width))))} visible rows (500 rows / 5,000 cells display limit). ` +
          counts
            .map((count, i) =>
              count
                ? `${rows[0][i]}: sum ${sums[i]}, average ${sums[i] / count}`
                : ''
            )
            .filter(Boolean)
            .join(' · ')
      }
      filter.oninput = draw
      draw()
      root.append(
        button(
          'Add Row',
          () => {
            rows.push(Array(rows[0]?.length || 1).fill(''))
            update(HashTools.writeCSV(rows))
            draw()
          },
          true
        ),
        button(
          'Convert To Markdown Table',
          () => {
            update(HashTools.markdownTable(rows))
            host.rerender()
          },
          true
        )
      )
    }
    function regex() {
      let settings = { pattern: '', flags: 'g', replacement: '' },
        body = source
      const header = source.match(/^# regex: (.+)\r?\n/)
      if (header) {
        try {
          settings = { ...settings, ...HashTools.json(header[1]) }
          body = source.slice(header[0].length)
        } catch {}
      }
      const pattern = field('Pattern', settings.pattern),
        flags = field('Flags', settings.flags),
        replace = field('Replacement', settings.replacement),
        input = field('Test Text', body, true),
        tests = field(
          'Expected Matches (JSON Array)',
          JSON.stringify(settings.tests || [])
        ),
        status = el('p', undefined, 'hint'),
        highlight = el('pre'),
        groups = el('pre'),
        preview = el('pre')
      root.append(status, highlight, groups, preview)
      let generation = 0,
        timer
      async function run(persist = false) {
        const version = ++generation
        const data = {
          pattern: pattern.value,
          flags: flags.value,
          body: input.value,
          replacement: replace.value
        }
        let expected
        try {
          expected = HashTools.json(tests.value)
          if (!Array.isArray(expected)) throw Error('Expected a JSON array.')
          if (!view && persist)
            update(
              '# regex: ' +
                JSON.stringify({
                  pattern: data.pattern,
                  flags: data.flags,
                  replacement: data.replacement,
                  tests: expected
                }) +
                '\n' +
                data.body
            )
          const result = await runRegex(data)
          if (version !== generation || !root.isConnected) return
          highlight.replaceChildren()
          let at = 0
          for (const match of result.matches) {
            highlight.append(
              document.createTextNode(data.body.slice(at, match.index))
            )
            highlight.append(el('mark', match.text || '∅'))
            at = match.index + match.text.length
          }
          highlight.append(document.createTextNode(data.body.slice(at)))
          groups.textContent = JSON.stringify(result.matches, null, 2)
          preview.textContent = result.output
          status.textContent = `${result.matches.length} matches${result.limited ? ' (limit reached)' : ''}. ${expected.length ? (JSON.stringify(expected) === JSON.stringify(result.matches.map((m) => m.text)) ? 'Test passed.' : 'Test failed.') : ''}`
        } catch (e) {
          if (version === generation) status.textContent = e.message
        }
      }
      for (const f of [pattern, flags, replace, input, tests])
        f.oninput = () => {
          clearTimeout(timer)
          timer = setTimeout(() => run(true), 300)
        }
      cleanup = () => {
        generation++
        clearTimeout(timer)
        cancelWorkers()
      }
      run()
    }
    function json() {
      const input = field('JSON Source', source, true),
        path = field('JSON Pointer', ''),
        output = el('div'),
        status = el('p', undefined, 'hint')
      path.readOnly = false
      root.append(status, output)
      function draw() {
        output.replaceChildren()
        try {
          const value = HashTools.pointer(
            HashTools.json(input.value),
            path.value
          )
          let count = 0
          function tree(v, key, depth) {
            if (++count > 2000 || depth > 40) return el('p', 'Tree truncated.')
            if (v && typeof v === 'object') {
              const d = el('details'),
                s = el(
                  'summary',
                  key + ` (${Array.isArray(v) ? 'Array' : 'Object'})`
                )
              d.open = depth < 2
              d.append(s)
              for (const [k, item] of Object.entries(v))
                d.append(tree(item, k, depth + 1))
              return d
            }
            return el('pre', key + ': ' + JSON.stringify(v))
          }
          output.append(tree(value, '$', 0))
          status.textContent = 'Valid JSON'
        } catch (e) {
          status.textContent = e.message
        }
      }
      input.oninput = () => {
        update(input.value)
        draw()
      }
      path.oninput = draw
      draw()
    }
    function markdownView(slides = false) {
      const container = el('article', undefined, 'markdown-preview')
      root.append(container)
      if (!slides) {
        markdown(source, container)
        root.append(button('Print / Save PDF', () => print()))
        return
      }
      const pages = source.split(/^---[ \t]*\r?$/m, 201)
      if (pages.length > 200) {
        pages.length = 200
        root.append(
          el(
            'p',
            'Slide display limit: first 200 slides. Source remains intact.',
            'hint'
          )
        )
      }
      let page = 0
      const bar = el('div'),
        status = el('span')
      bar.append(
        button('Previous', () => show(page - 1)),
        status,
        button('Next', () => show(page + 1))
      )
      root.prepend(bar)
      function show(index) {
        page = Math.max(0, Math.min(pages.length - 1, index))
        const parts = pages[page].split(/^\?\?\?\s*$/m)
        markdown(parts[0], container)
        if (parts[1]) {
          const notes = el('details')
          notes.append(
            el('summary', 'Speaker Notes'),
            el('pre', parts.slice(1).join('\n'))
          )
          container.append(notes)
        }
        status.textContent = ` ${page + 1} / ${pages.length} `
      }
      const key = (e) => {
        if (
          e.target.matches('input,textarea,select') ||
          document.querySelector('dialog[open]')
        )
          return
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          show(page + 1)
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          show(page - 1)
        }
      }
      document.addEventListener('keydown', key)
      cleanup = () => document.removeEventListener('keydown', key)
      show(0)
    }
    function diagram() {
      const graph = svg('svg', {
          viewBox: '0 0 960 600',
          role: 'img',
          'aria-label': 'Flowchart',
          class: 'diagram-svg'
        }),
        nodes = new Map(),
        edges = []
      for (const line of source.split('\n', 100)) {
        if (line.length > 4000)
          throw Error('Diagram line limit: 4,000 characters.')
        const parts = line.trim().split('->', 101)
        if (parts.length < 2) continue
        for (let i = 0; i < parts.length - 1; i++) {
          const clean = (s) => s.trim().replace(/^\[|\]$/g, '')
          const tail = parts[i + 1].split(/:\s*/, 2)
          const from = clean(parts[i]),
            to = clean(tail[0])
          if (!from || !to) continue
          for (const name of [from, to])
            if (!nodes.has(name)) nodes.set(name, nodes.size)
          edges.push({ from, to, label: tail[1] || '' })
        }
      }
      if (nodes.size > 60) {
        root.append(el('p', 'Diagram limit: 60 nodes.'))
        return
      }
      const pos = (name) => {
        const i = nodes.get(name)
        return { x: 30 + (i % 4) * 235, y: 40 + Math.floor(i / 4) * 100 }
      }
      graph.setAttribute(
        'viewBox',
        `0 0 960 ${Math.max(200, Math.ceil(nodes.size / 4) * 100 + 50)}`
      )
      for (const edge of edges) {
        const a = pos(edge.from),
          b = pos(edge.to)
        graph.append(
          svg('line', {
            x1: a.x + 95,
            y1: a.y + 25,
            x2: b.x + 95,
            y2: b.y + 25,
            stroke: 'currentColor'
          })
        )
        const label = svg('text', {
          x: (a.x + b.x) / 2 + 95,
          y: (a.y + b.y) / 2 + 20
        })
        label.textContent = (edge.label ? edge.label + ' ' : '') + '→'
        graph.append(label)
      }
      for (const [name] of nodes) {
        const p = pos(name)
        graph.append(
          svg('rect', {
            x: p.x,
            y: p.y,
            width: 190,
            height: 50,
            rx: 3,
            fill: 'var(--bg)',
            stroke: 'var(--accent)'
          })
        )
        const t = svg('text', {
          x: p.x + 95,
          y: p.y + 30,
          'text-anchor': 'middle'
        })
        t.textContent = name.slice(0, 24)
        const title = svg('title')
        title.textContent = name
        t.append(title)
        graph.append(t)
      }
      root.append(graph)
      root.append(button('Download SVG', () => host.svg(graph)))
      if (!nodes.size)
        root.append(
          el('p', 'Use [Input] -> [Process] -> [Output] or A -> B: label.')
        )
    }
    function outline() {
      const search = field('Search Outline', ''),
        container = el('div')
      search.readOnly = false
      root.append(container)
      let mindmap = false,
        currentGraph
      function draw() {
        container.replaceChildren()
        const stack = [{ depth: 0, node: container, x: 0, y: 0 }],
          entries = []
        for (const line of source.split('\n', 1000)) {
          if (!line.trim()) continue
          const m = line.match(/^(#{1,6})\s+(.*)/),
            depth = m
              ? m[1].length
              : Math.min(8, Math.floor(line.match(/^\s*/)[0].length / 2) + 1),
            text = m ? m[2] : line.trim().replace(/^[-*]\s+/, '')
          if (
            search.value &&
            !text.toLowerCase().includes(search.value.toLowerCase())
          )
            continue
          while (stack.length > 1 && stack.at(-1).depth >= depth) stack.pop()
          const d = el('details')
          d.open = true
          d.append(el('summary', text))
          stack.at(-1).node.append(d)
          const entry = {
            depth,
            node: d,
            text,
            x: 20 + (depth - 1) * 65,
            y: 30 + entries.length * 42,
            parent: stack.at(-1)
          }
          entries.push(entry)
          stack.push(entry)
        }
        currentGraph = svg('svg', {
          viewBox: `0 0 1000 ${entries.length * 42 + 40}`,
          role: 'img',
          'aria-label': 'Outline Mindmap'
        })
        for (const entry of entries) {
          if (entry.parent.text)
            currentGraph.append(
              svg('path', {
                d: `M ${entry.parent.x + 8} ${entry.parent.y + 8} V ${entry.y - 5} H ${entry.x}`,
                fill: 'none',
                stroke: 'var(--accent)'
              })
            )
          const text = svg('text', {
            x: entry.x,
            y: entry.y,
            fill: 'currentColor',
            'font-size': 16
          })
          text.textContent = entry.text.slice(0, 100)
          currentGraph.append(text)
        }
        if (mindmap) {
          container.replaceChildren(currentGraph)
          currentGraph.style.width = '100%'
          currentGraph.style.minHeight = '150px'
        }
      }
      search.oninput = draw
      root.prepend(
        button('Toggle Outline / Mindmap', () => {
          mindmap = !mindmap
          draw()
        })
      )
      draw()
      root.append(button('Download Mindmap SVG', () => host.svg(currentGraph)))
    }
    function chart() {
      let rows
      try {
        rows = HashTools.csv(source)
      } catch (e) {
        root.append(el('p', e.message))
        return
      }
      const select = el('select')
      select.setAttribute('aria-label', 'Chart Type')
      for (const kind of ['Bar', 'Line']) {
        const o = el('option', kind)
        select.append(o)
      }
      root.append(select)
      const graph = svg('svg', {
        viewBox: '0 0 900 500',
        role: 'img',
        'aria-label': 'Data Chart',
        class: 'diagram-svg'
      })
      root.append(graph)
      function draw() {
        graph.replaceChildren()
        const data = rows
          .slice(1, 101)
          .map((row) => ({ label: row[0], value: Number(row[1]) }))
          .filter((row) => Number.isFinite(row.value))
        if (!data.length) {
          root.append(
            el('p', 'Use CSV with a label column and numeric value column.')
          )
          return
        }
        const max = Math.max(0, ...data.map((r) => r.value)),
          min = Math.min(0, ...data.map((r) => r.value)),
          range = max - min || 1,
          y = (v) => 430 - ((v - min) / range) * 380,
          w = 800 / data.length
        graph.append(
          svg('line', {
            x1: 60,
            y1: y(0),
            x2: 860,
            y2: y(0),
            stroke: 'currentColor'
          })
        )
        let points = ''
        data.forEach((row, i) => {
          const x = 60 + i * w
          points += `${x + w / 2},${y(row.value)} `
          if (select.value === 'Bar')
            graph.append(
              svg('rect', {
                x: x + 2,
                y: Math.min(y(0), y(row.value)),
                width: Math.max(1, w - 4),
                height: Math.max(1, Math.abs(y(row.value) - y(0))),
                fill: 'var(--accent)'
              })
            )
          const t = svg('text', {
            x: x + w / 2,
            y: 460,
            'text-anchor': 'middle',
            'font-size': Math.min(14, w)
          })
          t.textContent = row.label
          graph.append(t)
          const v = svg('text', {
            x: x + w / 2,
            y: y(row.value) - 8,
            'text-anchor': 'middle',
            'font-size': Math.min(14, w)
          })
          v.textContent = row.value
          graph.append(v)
        })
        if (select.value === 'Line')
          graph.append(
            svg('polyline', {
              points,
              fill: 'none',
              stroke: 'var(--accent)',
              'stroke-width': 3
            })
          )
      }
      select.onchange = draw
      draw()
      root.append(button('Download Chart SVG', () => host.svg(graph)))
    }
    function render(doc, pane) {
      cleanup()
      cleanup = () => {}
      ++epoch
      source = doc.data
      view = doc.mode === 'view'
      root = pane
      root.replaceChildren()
      pane.hidden = false
      try {
        ;({
          grid,
          regex,
          json,
          markdown: () => markdownView(),
          slides: () => markdownView(true),
          diagram,
          outline,
          chart
        })[doc.type]()
      } catch (e) {
        root.append(el('p', e.message, 'calc-error'))
      }
    }
    return {
      render,
      capture: () => source,
      scrub() {
        cleanup()
        cleanup = () => {}
        source = ''
        ++epoch
      },
      disable(value) {
        if (root)
          root.querySelectorAll('input,textarea,button').forEach((n) => {
            n.disabled = value
          })
      }
    }
  }
  globalThis.ToolkitUI = { create, markdown, runRegex, cancelWorkers }
})()
