;(() => {
  // Read-only viewer helpers. No state, storage, or network access.
  const ALLOWED = new Set([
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
  function safeStyle(css) {
    const parsed = document.createElement('span').style,
      safe = document.createElement('span').style
    parsed.cssText = css
    for (const property of parsed)
      if (
        ALLOWED.has(property) &&
        !/(?:url\s*\(|image-set\s*\(|var\s*\(|attr\s*\(|\\)/i.test(
          parsed.getPropertyValue(property)
        )
      )
        safe.setProperty(property, parsed.getPropertyValue(property))
    return safe.cssText
  }
  function render(viewer, text) {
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
  const api = { safeStyle, render }
  globalThis.HashViewer = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})()
