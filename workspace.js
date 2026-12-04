;(() => {
  const types = [
      'note',
      'diff',
      'calc',
      'board',
      'grid',
      'regex',
      'slides',
      'diagram',
      'markdown',
      'json',
      'outline',
      'chart'
    ],
    themes = ['crimson', 'gruvbox', 'paper']
  function invalid() {
    const error = new Error('Invalid workspace data.')
    error.name = 'ValidationError'
    throw error
  }
  function validateDocument(value) {
    const keys = ['v', 'type', 'mode', 'theme', 'enc', 'data']
    if (value?.v === 3) {
      if (
        Object.keys(value).length !== 6 ||
        keys.some((key) => !Object.hasOwn(value, key)) ||
        value.type !== 'workspace' ||
        !themes.includes(value.theme) ||
        !['edit', 'view'].includes(value.mode) ||
        value.enc !== false
      )
        invalid()
      const bundle = value.data
      if (
        !bundle ||
        Object.keys(bundle).sort().join(',') !== 'active,id,notes' ||
        typeof bundle.id !== 'string' ||
        bundle.id.length > 80 ||
        !Array.isArray(bundle.notes) ||
        !bundle.notes.length ||
        bundle.notes.length > 32 ||
        !Number.isInteger(bundle.active) ||
        bundle.active < 0 ||
        bundle.active >= bundle.notes.length
      )
        invalid()
      const ids = new Set()
      const notes = bundle.notes.map((note) => {
        if (
          !note ||
          Object.keys(note).sort().join(',') !== 'data,id,title,type' ||
          typeof note.id !== 'string' ||
          note.id.length > 80 ||
          ids.has(note.id) ||
          typeof note.title !== 'string' ||
          note.title.length > 120 ||
          !types.includes(note.type) ||
          typeof note.data !== 'string'
        )
          invalid()
        ids.add(note.id)
        return {
          id: note.id,
          title: note.title,
          type: note.type,
          data: note.data
        }
      })
      const result = {
        v: 3,
        type: 'workspace',
        mode: value.mode,
        theme: value.theme,
        enc: false,
        data: { id: bundle.id, active: bundle.active, notes }
      }
      if (new TextEncoder().encode(JSON.stringify(result)).length > 4000000)
        invalid()
      return result
    }
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.keys(value).length !== keys.length ||
      keys.some((key) => !Object.hasOwn(value, key)) ||
      value.v !== 2 ||
      !types.includes(value.type) ||
      !themes.includes(value.theme) ||
      !['edit', 'view'].includes(value.mode) ||
      value.enc !== false ||
      typeof value.data !== 'string' ||
      new TextEncoder().encode(value.data).length > 3900000
    )
      invalid()
    return {
      v: 2,
      type: value.type,
      mode: value.mode,
      theme: value.theme,
      enc: false,
      data: value.data
    }
  }
  function encodeDocument(value) {
    const encoded = JSON.stringify(validateDocument(value))
    if (new TextEncoder().encode(encoded).length > 4000000) invalid()
    return encoded
  }
  function decodeDocument(payload) {
    let value
    try {
      value = JSON.parse(payload)
    } catch {
      /* Literal legacy text. */
    }
    if (value?.v === 2 || value?.v === 3) return validateDocument(value)
    const pad =
        typeof module !== 'undefined' ? require('./scratchpad.js') : Scratchpad,
      old = pad.decodePayload(payload)
    const document = validateDocument({
      v: 2,
      type: 'note',
      mode: old.mode,
      theme: old.theme,
      enc: false,
      data: old.text
    })
    // Legacy presentation stays out of the exact v2 wire schema; host applies it locally.
    return document
  }
  const api = { validateDocument, encodeDocument, decodeDocument, types }
  globalThis.Workspace = api
  if (typeof module !== 'undefined') module.exports = api
})()
