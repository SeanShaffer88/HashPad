/* One canonical function is embedded in the bookmarklet and userscript. */
;(() => {
  async function capture(kind, target, privilegedOpen) {
    const destination = new URL(target)
    if (
      !['https:', 'http:'].includes(destination.protocol) ||
      destination.username ||
      destination.password
    )
      throw Error('Invalid HashPad target.')
    destination.hash = ''
    if (!['text', 'links'].includes(kind)) throw Error('Unknown capture mode.')
    const selection = window.getSelection(),
      text = selection ? selection.toString() : ''
    if (!text.trim() || !selection.rangeCount)
      throw Error('Select visible page text or links before clipping.')
    if (text.length > 100000)
      throw Error(
        'Selection limit: 100,000 characters. Select a smaller section.'
      )
    let content = text
    if (kind === 'links') {
      const found = [],
        seen = new Set()
      function add(anchor) {
        if (
          !anchor ||
          !anchor.getClientRects().length ||
          getComputedStyle(anchor).visibility === 'hidden'
        )
          return
        try {
          const url = new URL(anchor.getAttribute('href'), location.href)
          if (
            !['https:', 'http:'].includes(url.protocol) ||
            url.username ||
            url.password ||
            seen.has(url.href) ||
            url.href.length > 4000
          )
            return
          seen.add(url.href)
          found.push(
            `[${(anchor.innerText || anchor.textContent || url.hostname)
              .replace(/[\r\n\[\]]/g, ' ')
              .trim()
              .slice(0, 200)}] - ${url.href}`
          )
        } catch {}
      }
      for (let i = 0; i < Math.min(selection.rangeCount, 10); i++) {
        const range = selection.getRangeAt(i)
        const parent =
          range.commonAncestorContainer.nodeType === 1
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement
        add(parent?.closest('a[href]'))
        let scanned = 0
        for (const anchor of parent?.querySelectorAll('a[href]') || []) {
          if (++scanned > 5000)
            throw Error(
              'Selection spans too many links. Select a smaller region.'
            )
          if (range.intersectsNode(anchor)) add(anchor)
          if (found.length >= 200) break
        }
        if (found.length >= 200) break
      }
      if (!found.length)
        throw Error(
          'No selected HTTP(S) links. Select the link text or a region containing links.'
        )
      content = found.slice(0, 200).join('\n')
    }
    const source = new URL(location.href)
    source.username = ''
    source.password = ''
    source.search = ''
    source.hash = ''
    const title = (document.title || source.hostname)
      .replace(/[\r\n\u0000-\u001f]/g, ' ')
      .trim()
      .slice(0, 200)
    const note = `# Clipped: ${title}\n\n## Source\n${source.href}\n\n## ${kind === 'links' ? 'Selected Links' : 'Selected Text'}\n${content}`
    if (note.length > 200000)
      throw Error('Clip exceeds the 200,000-character limit.')
    let reserved = null
    if (!privilegedOpen) {
      reserved = window.open('about:blank', '_blank')
      if (!reserved)
        throw Error(
          'Popup blocked. Allow this bookmarklet to open a tab, then try again.'
        )
      reserved.opener = null
    }
    try {
      const payload = JSON.stringify({
        v: 2,
        type: 'note',
        mode: 'edit',
        theme: 'crimson',
        enc: false,
        data: note
      })
      let encoded
      if (typeof CompressionStream === 'function') {
        try {
          const bytes = new Uint8Array(
            await new Response(
              new Blob([payload])
                .stream()
                .pipeThrough(new CompressionStream('deflate-raw'))
            ).arrayBuffer()
          )
          let raw = ''
          for (let i = 0; i < bytes.length; i += 8192)
            raw += String.fromCharCode(...bytes.subarray(i, i + 8192))
          encoded = btoa(raw)
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '')
        } catch {
          encoded = null
        }
      }
      if (encoded) destination.hash = encoded
      else destination.hash = encodeURIComponent(note)
      if (destination.href.length > 150000)
        throw Error(
          'Clip link exceeds the 150,000-character transport limit. Select less content.'
        )
      if (privilegedOpen) privilegedOpen(destination.href)
      else reserved.location.replace(destination.href)
      return destination.href
    } catch (error) {
      if (reserved && !reserved.closed) reserved.close()
      throw error
    }
  }
  function bookmarklet(kind, target) {
    const safe = HashWorkflow.shareBase(target)
    return (
      'javascript:void(' +
      capture.toString() +
      ')(' +
      JSON.stringify(kind) +
      ',' +
      JSON.stringify(safe) +
      ').catch(error=>alert("HashPad: "+error.message));'
    )
  }
  function userscript(target) {
    const safe = HashWorkflow.shareBase(target)
    return `// ==UserScript==\n// @name         HashPad Clipper\n// @namespace    https://github.com/SeanShaffer88/textarea\n// @version      1.0.1\n// @description  Clip selected text or selected links to HashPad on demand.\n// @match        https://*/*\n// @match        http://*/*\n// @grant        GM_registerMenuCommand\n// @grant        GM_openInTab\n// @run-at       document-end\n// @noframes\n// @license      MIT\n// ==/UserScript==\n\n(() => {\n  const target=${JSON.stringify(safe)};\n  const capture=${capture.toString()};\n  for(const [label,kind] of [['Clip Selection To HashPad','text'],['Clip Selected Links To HashPad','links']])GM_registerMenuCommand(label,()=>capture(kind,target,url=>GM_openInTab(url,{active:true,insert:true})).catch(error=>alert('HashPad: '+error.message)));\n})();\n`
  }
  globalThis.HashClipper = { capture, bookmarklet, userscript }
  if (typeof module !== 'undefined') module.exports = globalThis.HashClipper
})()
