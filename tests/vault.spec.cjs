const { test, expect } = require('@playwright/test')
const { deflateRawSync, inflateRawSync } = require('node:zlib')
const fs = require('node:fs/promises')
const path = require('node:path')
const vm = require('node:vm')
const load = name => require('../dist/' + name + '.js')
const password = '  Synthetic test phrase 雪 123!  '
const note = data => ({ v: 2, type: 'note', mode: 'edit', theme: 'crimson', enc: false, data })
const wrapperHash = envelope => '#vault1.' + deflateRawSync(Buffer.from(JSON.stringify(envelope))).toString('base64url')
const flip = value => { const bytes = Buffer.from(value, 'base64url'); bytes[0] ^= 1; return bytes.toString('base64url') }
const aad = envelope => new TextEncoder().encode(JSON.stringify(['HashVault', 2, envelope.type, envelope.mode, envelope.theme, 'PBKDF2-SHA256', 600000, 'AES-GCM-256', 128]))

test('packed vault encrypts before compression with nonextractable keys and fresh IVs', async () => {
  const Vault = load('vault')
  const secret = 'SYNTHETIC-PRIVATE-SENTINEL-雪'
  const session = await Vault.createSession(password)
  expect(session.key.extractable).toBe(false)
  expect(session.key.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 })
  expect([...session.key.usages].sort()).toEqual(['decrypt', 'encrypt'])
  expect(session.salt).toHaveLength(16)
  await expect(crypto.subtle.exportKey('raw', session.key)).rejects.toThrow()
  const first = await Vault.seal(note(secret), session)
  const second = await Vault.seal(note(secret), session)
  expect(first).toMatch(/^#vault1\.[A-Za-z0-9_-]+$/)
  expect(second).not.toBe(first)
  const a = await Vault.parseEnvelope(first)
  const b = await Vault.parseEnvelope(second)
  expect(Buffer.from(a.data.iv, 'base64url')).toHaveLength(12)
  expect(a.data.iv).not.toBe(b.data.iv)
  expect(a.data.salt).toBe(b.data.salt)
  expect(a.data.ciphertext).not.toBe(b.data.ciphertext)
  expect(Object.keys(a).sort()).toEqual(['data', 'enc', 'mode', 'theme', 'type', 'v'])
  expect(Object.keys(a.data).sort()).toEqual(['ciphertext', 'iv', 'salt'])
  const inflated = inflateRawSync(Buffer.from(first.slice('#vault1.'.length), 'base64url')).toString()
  expect(inflated).not.toContain(secret)
  expect(inflated).not.toContain(password)
  expect(a.enc).toBe(true)
  expect(await Vault.open(a, session)).toEqual(note(secret))
  expect((await Vault.unlock(a, password)).document).toEqual(note(secret))
  await expect(Vault.unlock(a, password.trim())).rejects.toThrow('Could not unlock this link.')
  const another = await Vault.createSession(password)
  expect([...another.salt]).not.toEqual([...session.salt])
})

test('packed vault round trips every source-only type and binds visible metadata', async () => {
  const Vault = load('vault')
  const session = await Vault.createSession(password)
  for (const type of ['note', 'diff', 'calc', 'board']) {
    const document = { ...note('Shared source 雪'), type, mode: 'view', theme: 'paper' }
    const encrypted = await Vault.seal(document, session)
    const envelope = await Vault.parseEnvelope(encrypted)
    expect(envelope).toMatchObject({ v: 2, type, mode: 'view', theme: 'paper', enc: true })
    expect(await Vault.open(envelope, session)).toEqual(document)
    for (const changed of [{ type: type === 'note' ? 'diff' : 'note' }, { mode: 'edit' }, { theme: 'crimson' }]) {
      await expect(Vault.open({ ...envelope, ...changed }, session)).rejects.toThrow('Could not unlock this link.')
    }
  }
})

test('packed vault rejects wrong passwords, tampering, and malformed shapes generically', async () => {
  const Vault = load('vault')
  const session = await Vault.createSession(password)
  const envelope = await Vault.parseEnvelope(await Vault.seal(note('Secret'), session))
  await expect(Vault.unlock(envelope, 'Wrong synthetic phrase')).rejects.toThrow('Could not unlock this link.')
  for (const field of ['salt', 'iv', 'ciphertext']) {
    await expect(Vault.open({ ...envelope, data: { ...envelope.data, [field]: flip(envelope.data[field]) } }, session)).rejects.toThrow('Could not unlock this link.')
  }
  for (const altered of [
    { ...envelope, iterations: 1e12 }, { ...envelope, v: 3 }, { ...envelope, enc: false },
    { ...envelope, type: 'unknown' }, { ...envelope, extra: 'field' },
    ...['salt', 'iv', 'ciphertext'].map(field => ({ ...envelope, data: { ...envelope.data, [field]: 'abc' } })),
  ]) await expect(Vault.parseEnvelope(wrapperHash(altered))).rejects.toThrow('Could not unlock this link.')
  expect(Vault.isVaultHash('#vault1.corrupt')).toBe(true)
  await expect(Vault.parseEnvelope('#vault1.corrupt')).rejects.toThrow('Could not unlock this link.')
})

test('vault rejects authenticated inner/outer metadata mismatches', async () => {
  const Vault = load('vault')
  const session = await Vault.createSession(password)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const outer = { v: 2, type: 'diff', mode: 'edit', theme: 'crimson', enc: true }
  const inner = note('Correctly authenticated but wrong inner type')
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(outer), tagLength: 128 }, session.key, new TextEncoder().encode(JSON.stringify(inner)))
  const envelope = { ...outer, data: { salt: Buffer.from(session.salt).toString('base64url'), iv: Buffer.from(iv).toString('base64url'), ciphertext: Buffer.from(ciphertext).toString('base64url') } }
  await expect(Vault.open(envelope, session)).rejects.toThrow('Could not unlock this link.')
})

test('vault rejects attacker-selected work factors before derivation and missing crypto safely', async () => {
  const source = await fs.readFile(path.resolve(__dirname, '../dist/vault.js'), 'utf8')
  let derives = 0
  const context = {
    module: { exports: {} }, TextEncoder, TextDecoder, Uint8Array, Blob, Response, DecompressionStream, btoa, atob,
    crypto: { subtle: { importKey() { derives++; throw new Error('Unexpected derivation') } } },
  }
  vm.runInNewContext(source, context)
  const invalidError = await Promise.resolve(context.module.exports.unlock({ v: 2, type: 'note', mode: 'edit', theme: 'crimson', enc: true, iterations: 1e12, data: { salt: 'a', iv: 'b', ciphertext: 'c' } }, password)).then(() => null, error => error)
  expect(invalidError?.message).toBe('Could not unlock this link.')
  expect(derives).toBe(0)
  context.crypto = undefined
  const missingError = await Promise.resolve(context.module.exports.createSession(password)).then(() => null, error => error)
  expect(missingError?.message).toMatch(/Web Crypto|secure context/i)
})
