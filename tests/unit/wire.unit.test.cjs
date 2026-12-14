// Unit tests for the plain wire format. Run with node:test. No browser needed.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const Scratchpad = require('../../scratchpad.js')
const Workspace = require('../../workspace.js')

test('compress and decompress round trip empty and unicode text', async () => {
  for (const text of ['', 'plain', '雪 unicode ✓', 'a\0b\nc']) {
    const hash = await Scratchpad.compress(text)
    assert.match(hash, /^[A-Za-z0-9_-]*$/)
    assert.equal(await Scratchpad.decompress(hash), text)
  }
})

test('decompress rejects malformed and truncated input', async () => {
  const hash = await Scratchpad.compress('hello world')
  const bad = [
    '!!!',
    'a b c',
    hash.slice(0, Math.floor(hash.length / 2)),
    Buffer.from('not deflate at all').toString('base64url'),
    'A'.repeat(2000001)
  ]
  for (const value of bad)
    await assert.rejects(Scratchpad.decompress(value))
  await assert.rejects(Scratchpad.decompress(hash, 123), /document limit/i)
})

test('workspace validation rejects wrong versions and bad shapes', () => {
  const good = {
    v: 2,
    type: 'note',
    mode: 'edit',
    theme: 'crimson',
    enc: false,
    data: 'text'
  }
  assert.deepEqual(Workspace.validateDocument(good), good)
  const bad = [
    null,
    'text',
    [],
    { ...good, v: 1 },
    { ...good, v: 4 },
    { ...good, type: 'unknown' },
    { ...good, mode: 'admin' },
    { ...good, theme: 'neon' },
    { ...good, enc: true },
    { ...good, data: 42 },
    { ...good, extra: true },
    { v: 2, type: 'note', mode: 'edit', theme: 'crimson', enc: false }
  ]
  for (const value of bad) assert.throws(() => Workspace.validateDocument(value))
})

test('workspace validation rejects bad bundles', () => {
  const noteEntry = { id: 'a', title: 'A', type: 'note', data: 'x' }
  const bundle = (data) => ({
    v: 3,
    type: 'workspace',
    mode: 'edit',
    theme: 'crimson',
    enc: false,
    data
  })
  assert.equal(
    Workspace.validateDocument(
      bundle({ id: 'w', active: 0, notes: [noteEntry] })
    ).v,
    3
  )
  const badBundles = [
    { id: 'w', active: 1, notes: [noteEntry] },
    { id: 'w', active: -1, notes: [noteEntry] },
    { id: 'w', active: 0, notes: [] },
    { id: 'w', active: 0, notes: [noteEntry, noteEntry] },
    {
      id: 'w',
      active: 0,
      notes: Array.from({ length: 33 }, (_, i) => ({
        ...noteEntry,
        id: 'n' + i
      }))
    },
    { id: 'w', active: 0, notes: [{ ...noteEntry, data: 1 }] }
  ]
  for (const data of badBundles)
    assert.throws(() => Workspace.validateDocument(bundle(data)))
})

test('workspace validation rejects oversize data', () => {
  assert.throws(() =>
    Workspace.validateDocument({
      v: 2,
      type: 'note',
      mode: 'edit',
      theme: 'crimson',
      enc: false,
      data: 'x'.repeat(3900001)
    })
  )
})

test('legacy payload decode keeps plain text and rejects nothing valid', () => {
  assert.equal(Scratchpad.decodePayload('hello').text, 'hello')
  assert.equal(Scratchpad.decodePayload('雪').text, '雪')
  const doc = Workspace.decodeDocument('legacy text')
  assert.equal(doc.data, 'legacy text')
  assert.equal(doc.type, 'note')
})
