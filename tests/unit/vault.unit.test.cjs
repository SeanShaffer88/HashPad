// Unit tests for HashVault edge cases. Run with node:test. No browser needed.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { deflateRawSync } = require('node:zlib')
const Vault = require('../../vault.js')

const password = 'Synthetic test phrase 123!'
const note = (data) => ({
  v: 2,
  type: 'note',
  mode: 'edit',
  theme: 'crimson',
  enc: false,
  data
})
const wrapperHash = (envelope) =>
  '#vault1.' +
  deflateRawSync(Buffer.from(JSON.stringify(envelope))).toString('base64url')
const GENERIC = /Could not unlock this link\./

test('empty and unicode payloads round trip', async () => {
  const session = await Vault.createSession(password)
  for (const data of ['', '雪 unicode ✓ é', 'line one\nline two\0end']) {
    const hash = await Vault.seal(note(data), session)
    const envelope = await Vault.parseEnvelope(hash)
    assert.deepEqual(await Vault.open(envelope, session), note(data))
  }
})

test('truncated and corrupt hashes are rejected generically', async () => {
  const session = await Vault.createSession(password)
  const hash = await Vault.seal(note('secret'), session)
  const bad = [
    hash.slice(0, Math.floor(hash.length / 2)),
    hash.slice(0, -4),
    '#vault1.',
    '#vault1.!!!not-base64url!!!',
    '#vault1.' + 'A'.repeat(64),
    '#vault1.' + Buffer.from('not deflate').toString('base64url'),
    '#other.' + hash.slice('#vault1.'.length),
    '',
    '#'
  ]
  for (const value of bad)
    await assert.rejects(Vault.parseEnvelope(value), GENERIC)
})

test('wrong version and wrong shape are rejected before decryption', async () => {
  const session = await Vault.createSession(password)
  const envelope = await Vault.parseEnvelope(
    await Vault.seal(note('secret'), session)
  )
  const altered = [
    { ...envelope, v: 1 },
    { ...envelope, v: 4 },
    { ...envelope, v: 3 },
    { ...envelope, enc: false },
    { ...envelope, mode: 'admin' },
    { ...envelope, theme: 'neon' },
    { ...envelope, extra: 'field' },
    { ...envelope, data: { salt: envelope.data.salt, iv: envelope.data.iv } }
  ]
  for (const value of altered) {
    await assert.rejects(Vault.parseEnvelope(wrapperHash(value)), GENERIC)
    await assert.rejects(Vault.open(value, session), GENERIC)
  }
})

test('bad salt and IV lengths are rejected', async () => {
  const session = await Vault.createSession(password)
  const envelope = await Vault.parseEnvelope(
    await Vault.seal(note('secret'), session)
  )
  const short = Buffer.from([1, 2, 3]).toString('base64url')
  const long = Buffer.alloc(64, 7).toString('base64url')
  for (const field of ['salt', 'iv'])
    for (const value of [short, long, '', '***', 'a b']) {
      const bad = {
        ...envelope,
        data: { ...envelope.data, [field]: value }
      }
      await assert.rejects(Vault.open(bad, session), GENERIC)
      await assert.rejects(Vault.parseEnvelope(wrapperHash(bad)), GENERIC)
    }
})

test('tampered ciphertext and tag are rejected', async () => {
  const session = await Vault.createSession(password)
  const envelope = await Vault.parseEnvelope(
    await Vault.seal(note('secret'), session)
  )
  const flipAt = (value, at) => {
    const bytes = Buffer.from(value, 'base64url')
    bytes[at] ^= 1
    return bytes.toString('base64url')
  }
  const ct = envelope.data.ciphertext
  const badValues = [
    flipAt(ct, 0),
    flipAt(ct, Buffer.from(ct, 'base64url').length - 1),
    ct.slice(0, -2),
    ''
  ]
  for (const value of badValues)
    await assert.rejects(
      Vault.open(
        { ...envelope, data: { ...envelope.data, ciphertext: value } },
        session
      ),
      GENERIC
    )
  await assert.rejects(Vault.unlock(envelope, 'Wrong phrase'), GENERIC)
})

test('oversize inputs are rejected', async () => {
  await assert.rejects(
    Vault.parseEnvelope('#vault1.' + 'A'.repeat(2000001)),
    GENERIC
  )
  const session = await Vault.createSession(password)
  await assert.rejects(Vault.seal(note('x'.repeat(4000001)), session))
  await assert.rejects(Vault.createSession(''), GENERIC)
  await assert.rejects(Vault.createSession('x'.repeat(1025)), GENERIC)
})
