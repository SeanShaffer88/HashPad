(() => {
  const types = ['note', 'diff', 'calc', 'board'], themes = ['crimson', 'gruvbox', 'paper']
  function invalid() { const error = new Error('Invalid workspace data.'); error.name = 'ValidationError'; throw error }
  function validateDocument(value) {
    const keys = ['v', 'type', 'mode', 'theme', 'enc', 'data']
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key)) || value.v !== 2 || !types.includes(value.type) || !themes.includes(value.theme) || !['edit', 'view'].includes(value.mode) || value.enc !== false || typeof value.data !== 'string' || new TextEncoder().encode(value.data).length > 3900000) invalid()
    return {v: 2, type: value.type, mode: value.mode, theme: value.theme, enc: false, data: value.data}
  }
  function encodeDocument(value) { const encoded = JSON.stringify(validateDocument(value)); if (new TextEncoder().encode(encoded).length > 4000000) invalid(); return encoded }
  function decodeDocument(payload) {
    let value
    try { value = JSON.parse(payload) } catch { /* Literal legacy text. */ }
    if (value?.v === 2) return validateDocument(value)
    const pad = typeof module !== 'undefined' ? require('./scratchpad.js') : Scratchpad, old = pad.decodePayload(payload)
    const document = validateDocument({v: 2, type: 'note', mode: old.mode, theme: old.theme, enc: false, data: old.text})
    // Legacy presentation stays out of the exact v2 wire schema; host applies it locally.
    return document
  }
  const api = {validateDocument, encodeDocument, decodeDocument}; globalThis.Workspace = api
  if (typeof module !== 'undefined') module.exports = api
})()
