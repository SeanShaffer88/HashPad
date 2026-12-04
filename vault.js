(() => {
  const ITERATIONS = 600000
  const aad = envelope => new TextEncoder().encode(JSON.stringify(['HashVault',envelope.v,envelope.type,envelope.mode,envelope.theme,'PBKDF2-SHA256',ITERATIONS,'AES-GCM-256',128]))
  function failure() { return new Error('Could not unlock this link.') }
  function available() { if (!globalThis.crypto?.subtle) throw new Error('Vault requires Web Crypto in a supported secure context (HTTPS or localhost).') }
  function b64(bytes) { let value = ''; for (let i = 0; i < bytes.length; i += 8192) value += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
  function bytes(value, limit) { if (typeof value !== 'string' || value.length > limit || !/^[A-Za-z0-9_-]+$/.test(value)) throw failure(); try { return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0)) } catch { throw failure() } }
  function validate(envelope) {
    const keys = ['v', 'type', 'mode', 'theme', 'enc', 'data']
    if (!envelope || Object.keys(envelope).length !== keys.length || keys.some(key => !Object.hasOwn(envelope,key)) || !([2,3].includes(envelope.v)) || !(envelope.v === 3 ? envelope.type === 'workspace' : deps().workspace.types.includes(envelope.type)) || !['edit','view'].includes(envelope.mode) || !['crimson','gruvbox','paper'].includes(envelope.theme) || envelope.enc !== true) throw failure()
    const data = envelope.data
    if (!data || Object.keys(data).length !== 3 || !['salt','iv','ciphertext'].every(key => Object.hasOwn(data,key))) throw failure()
    const salt = bytes(data.salt,30), iv = bytes(data.iv,24), ciphertext = bytes(data.ciphertext,5400000)
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16 || ciphertext.length > 4000016) throw failure()
    return {envelope:{v:envelope.v,type:envelope.type,mode:envelope.mode,theme:envelope.theme,enc:true,data:{salt:data.salt,iv:data.iv,ciphertext:data.ciphertext}},salt,iv,ciphertext}
  }
  function deps() { return typeof module !== 'undefined' ? {pad: require('./scratchpad.js'), workspace: require('./workspace.js')} : {pad: Scratchpad, workspace: Workspace} }
  async function derive(passphrase, salt) {
    available()
    if (typeof passphrase !== 'string' || !passphrase.length || passphrase.length > 1024) throw failure()
    const raw = new TextEncoder().encode(passphrase)
    try {
      const material = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey'])
      const key = await crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256'}, material, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt'])
      return {key, salt: new Uint8Array(salt)}
    } finally { raw.fill(0) }
  }
  const isVaultHash = hash => typeof hash === 'string' && hash.replace(/^#/, '').startsWith('vault1.')
  async function parseEnvelope(hash) {
    try {
      if (!isVaultHash(hash)) throw failure()
      const encoded = hash.replace(/^#/, '').slice(7)
      // Ciphertext JSON can exceed the normal document limit; inflate with a distinct hard ceiling.
      if (encoded.length > 2000000 || !/^[A-Za-z0-9_-]+$/.test(encoded)) throw failure()
      const data = bytes(encoded, 2000000)
      const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      const chunks = []; let length = 0
      try { while (true) { const {value, done} = await reader.read(); if (done) break; length += value.length; if (length > 6000000) { await reader.cancel(); throw failure() } chunks.push(value) } } finally { reader.releaseLock() }
      const result = new Uint8Array(length); let at = 0; for (const chunk of chunks) { result.set(chunk, at); at += chunk.length }
      return validate(JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(result))).envelope
    } catch { throw failure() }
  }
  async function createSession(passphrase) { available(); return derive(passphrase, crypto.getRandomValues(new Uint8Array(16))) }
  async function seal(document, session) {
    available()
    const {pad, workspace} = deps()
    const plain = new TextEncoder().encode(workspace.encodeDocument(document))
    try {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const header = {v:document.v,type:document.type,mode:document.mode,theme:document.theme,enc:true}
      const encrypted = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: aad(header), tagLength: 128}, session.key, plain)
      const envelope = {...header,data:{salt:b64(session.salt),iv:b64(iv),ciphertext:b64(new Uint8Array(encrypted))}}
      const hash = '#vault1.' + await pad.compress(JSON.stringify(envelope))
      if (hash.length > 2000000) throw new Error('Protected document exceeds the URL size limit.')
      return hash
    } finally { plain.fill(0) }
  }
  async function open(envelope, session) {
    try {
      available()
      const checked = validate(envelope)
      if (b64(session.salt) !== envelope.data.salt) throw failure()
      const plaintext = new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: checked.iv, additionalData: aad(envelope), tagLength: 128}, session.key, checked.ciphertext))
      try { if (plaintext.length > 4000000) throw failure(); const document = deps().workspace.validateDocument(JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(plaintext))); if (document.type !== envelope.type || document.mode !== envelope.mode || document.theme !== envelope.theme) throw failure(); return document } finally { plaintext.fill(0) }
    } catch { throw failure() }
  }
  async function unlock(envelope, passphrase) {
    try { const checked = validate(envelope); const session = await derive(passphrase, checked.salt); return {document: await open(checked.envelope, session), session} } catch { throw failure() }
  }
  const api = {isVaultHash, parseEnvelope, createSession, unlock, seal, open}; globalThis.HashVault = api
  if (typeof module !== 'undefined') module.exports = api
})()
