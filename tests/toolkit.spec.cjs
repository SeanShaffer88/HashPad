const { test, expect } = require('@playwright/test')
const { deflateRawSync, inflateRawSync } = require('node:zlib')
const { pathToFileURL } = require('node:url')
const path = require('node:path'),
  fs = require('node:fs/promises')
const Tools = require('../dist/toolkit.js'),
  Workspace = require('../dist/workspace.js'),
  Vault = require('../dist/vault.js')
const doc = (type, data, extra = {}) => ({
  v: 2,
  type,
  mode: 'edit',
  theme: 'crimson',
  enc: false,
  data,
  ...extra
})
const bundle = () => ({
  v: 3,
  type: 'workspace',
  mode: 'edit',
  theme: 'crimson',
  enc: false,
  data: {
    id: 'bundle-fixture',
    active: 1,
    notes: [
      { id: 'a', title: 'Keep', type: 'note', data: 'Keep this text' },
      {
        id: 'b',
        title: 'Secret',
        type: 'note',
        data: 'Synthetic private key fixture'
      }
    ]
  }
})
const hash = (value) =>
  deflateRawSync(JSON.stringify(value)).toString('base64url')
const decode = (url) =>
  JSON.parse(
    inflateRawSync(
      Buffer.from(new URL(url).hash.slice(1), 'base64url')
    ).toString()
  )
async function open(page, type = 'note', data = '', extra = {}) {
  await page.goto('./#' + hash(doc(type, data, extra)))
  await expect(page.locator('body')).toHaveAttribute('data-workspace', type)
}
async function drawer(page) {
  if (
    (await page.locator('#drawerToggle').getAttribute('aria-expanded')) !==
    'true'
  )
    await page.locator('#drawerToggle').click()
}
async function clipboard(page, fail = false) {
  await page.addInitScript((fail) => {
    window.writes = []
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value) => {
          if (fail) throw Error('Denied')
          window.writes.push(value)
        },
        readText: async () => 'Clipboard fixture'
      }
    })
  }, fail)
}

test('opening Regex does not rewrite raw notes or existing header formatting', async ({
  page
}) => {
  await clipboard(page)
  for (const source of [
    '# Raw note 雪\nKeep exact text 🙂',
    '# regex: { "pattern": "a", "flags": "g" }\na a'
  ]) {
    await open(page, 'note', source)
    await drawer(page)
    await page.getByLabel('Canvas View').selectOption('regex')
    await expect(page.getByLabel('Test Text', { exact: true })).toBeVisible()
    await page.getByLabel('Canvas View').selectOption('note')
    await expect(page.locator('#editor')).toHaveValue(source)
    const before = await page.evaluate(() => window.writes.length)
    await page.locator('#copyEditUrl').click()
    await expect
      .poll(() => page.evaluate(() => window.writes.length))
      .toBe(before + 1)
    expect(decode(await page.evaluate(() => window.writes.at(-1))).data).toBe(
      source
    )
  }
})
test('text tools preserve CSV quotes, Unicode encodings, JSON pointers and recipes', () => {
  const source = 'Name,Text\r\n"A,B","one\nline"\r\nC,"two ""quotes"""'
  const rows = Tools.csv(source)
  expect(Tools.csv(Tools.writeCSV(rows))).toEqual(rows)
  expect(rows[1]).toEqual(['A,B', 'one\nline'])
  expect(Tools.csv('| Name | Value |\n| --- | --- |\n| A | 2 |')).toEqual([
    ['Name', 'Value'],
    ['A', '2']
  ])
  expect(() => Tools.csv('a,"bad')).toThrow('Unclosed')
  const unicode = 'Snow 雪 🙂\u0000'
  expect(Tools.unbase64(Tools.base64(unicode))).toBe(unicode)
  expect(Tools.recipe(unicode, ['UTF-8 To Hex', 'Hex To UTF-8'])).toBe(unicode)
  expect(Tools.pointer({ 'a/b': { '~key': 4 } }, '/a~1b/~0key')).toBe(4)
  expect(() => Tools.pointer({}, '/__proto__')).toThrow()
  expect(
    Tools.recipe(' b \na\na', ['Trim Lines', 'Dedupe Lines', 'Sort A–Z'])
  ).toBe('a\nb')
  expect(() => Tools.recipe('x', ['constructor'])).toThrow()
  expect(Tools.template('Hello {{name}}', {}).missing).toEqual(['name'])
  expect(
    Tools.template('{{name}}', Object.fromEntries([['name', '$&']])).text
  ).toBe('$&')
  expect(Tools.cleanURLs('https://example.com/?utm_source=x&keep=1')).toBe(
    'https://example.com/?keep=1'
  )
  expect(Tools.config('A=1\nA=2\n[db]\nuser=a').duplicates).toEqual(['A'])
  expect(Tools.redact('KEY=private\n# heading')).not.toContain('private')
  expect(Tools.time('0').iso).toBe('1970-01-01T00:00:00.000Z')
  expect(Tools.csv('Name;Value\nA;2')).toEqual([
    ['Name', 'Value'],
    ['A', '2']
  ])
  expect(Tools.redact(' '.repeat(20000) + ':')).toBe(' '.repeat(20000) + ':')
  expect(() =>
    Tools.template(
      Array.from({ length: 101 }, (_, i) => '{{v' + i + '}}').join(''),
      {}
    )
  ).toThrow('100')
  expect(Tools.token('Basic ' + Tools.base64('user:fixture'))).toMatchObject({
    scheme: 'Basic',
    username: 'user',
    password: 'fixture'
  })
})
test('workspace v3 validates sizes and identities and encrypts every note', async () => {
  const value = bundle()
  expect(Workspace.decodeDocument(Workspace.encodeDocument(value))).toEqual(
    value
  )
  expect(() =>
    Workspace.validateDocument({ ...value, data: { ...value.data, active: 2 } })
  ).toThrow()
  expect(() =>
    Workspace.validateDocument({
      ...value,
      data: { ...value.data, notes: [value.data.notes[0], value.data.notes[0]] }
    })
  ).toThrow()
  const key = await Vault.createSession('Synthetic fixture phrase'),
    url = await Vault.seal(value, key),
    envelope = await Vault.parseEnvelope(url)
  expect(JSON.stringify(envelope)).not.toContain('private')
  expect(await Vault.open(envelope, key)).toEqual(value)
  await expect(Vault.unlock(envelope, 'wrong')).rejects.toThrow()
})
test('calculator time/base and unified patch retain correct output', () => {
  const Calc = require('../calc.js'),
    Diff = require('../diff.js'),
    Board = require('../board.js')
  expect(
    Calc.evaluateSheet(
      '2h in min\n0xff + 1 in binary\nrate = 45\nrate * 3 + 12%'
    ).results.map((r) => r.text)
  ).toEqual(['120 min', '0b100000000', '45', '151.2'])
  expect(
    Diff.compareLines('a b', 'ab', { ignoreWhitespace: true }).unchanged
  ).toBe(1)
  expect(Diff.unifiedDiff('old\n', 'new\n')).toContain(
    '@@ -1,1 +1,1 @@\n-old\n+new\n'
  )
  const source = '## Todo\n- [ ] A\n- [ ] B'
  const tasks = Board.parseMarkdown(source).tasks
  expect(Board.patchMarkdown(source, tasks[1].id, { move: -1 })).toBe(
    '## Todo\n- [ ] B\n- [ ] A'
  )
})
test('multi-note navigation, active-only wipe and encrypted URL survive reload', async ({
  page
}) => {
  await clipboard(page)
  await page.goto('./#' + hash(bundle()))
  await expect(page.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await drawer(page)
  await page.getByRole('button', { name: 'Keep', exact: true }).click()
  await expect(page.locator('#editor')).toHaveValue('Keep this text')
  await page.getByRole('button', { name: 'Secret', exact: true }).click()
  page.once('dialog', (d) => d.accept())
  await page
    .getByRole('button', { name: 'Copy Decrypted & Wipe Active', exact: true })
    .click()
  await expect(page.locator('#editor')).toHaveValue('Keep this text')
  expect(decode(page.url()).data.notes).toHaveLength(1)
  expect(await page.evaluate(() => window.writes)).toEqual([
    'Synthetic private key fixture'
  ])
  await page.reload()
  await expect(page.locator('#editor')).toHaveValue('Keep this text')
})
test('clipboard failure preserves active note during wipe', async ({
  page
}) => {
  await clipboard(page, true)
  await page.goto('./#' + hash(bundle()))
  await drawer(page)
  page.once('dialog', (d) => d.accept())
  await page
    .getByRole('button', { name: 'Copy Decrypted & Wipe Active', exact: true })
    .click()
  await expect(page.locator('#toast')).toContainText('Wipe stopped')
  await expect(page.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  expect(decode(page.url()).data.notes).toHaveLength(2)
})
test('command palette recipe previews before replacing current text', async ({
  page
}) => {
  await open(page, 'note', ' b \na\na')
  await page.keyboard.press('Control+k')
  await page.getByLabel('Find Command').fill('Dedupe Lines')
  await page.getByRole('button', { name: 'Dedupe Lines', exact: true }).click()
  await page
    .getByLabel('Recipe Steps (one command per line)')
    .fill('Trim Lines\nDedupe Lines\nSort A–Z')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(page.getByLabel('Result Preview')).toHaveValue('a\nb')
  await expect(page.locator('#editor')).toHaveValue(' b \na\na')
  await page
    .getByRole('button', { name: 'Apply To Active Note', exact: true })
    .click()
  await expect(page.locator('#editor')).toHaveValue('a\nb')
})
test('grid edits canonical source, filters and computes numeric stats', async ({
  page
}) => {
  await open(page, 'grid', 'Name,Value\nA,2\nB,4')
  await expect(page.locator('#workspacePane')).toContainText('average 3')
  await page.getByLabel('Row 2 Column 2').fill('6')
  await page.getByLabel('Row 2 Column 2').press('Tab')
  await expect(page.locator('#workspacePane')).toContainText('average 5')
  await drawer(page)
  await page.getByLabel('Canvas View').selectOption('note')
  await expect(page.locator('#editor')).toHaveValue('Name,Value\nA,6\nB,4')
})
test('regex worker times out pathological expressions and releases a healthy next run', async ({
  page
}) => {
  await open(page)
  const result = await page.evaluate(async () => {
    try {
      await ToolkitUI.runRegex(
        { pattern: '(a+)+$', flags: 'g', body: 'a'.repeat(100) + '!' },
        40
      )
      return 'bad'
    } catch (e) {
      return e.message
    }
  })
  expect(result).toContain('budget')
  expect(
    await page.evaluate(
      async () =>
        (
          await ToolkitUI.runRegex({
            pattern: '(?<word>a)(b)',
            flags: 'g',
            body: 'ab ab',
            replacement: '$2$1'
          })
        ).matches[0].named.word
    )
  ).toBe('a')
})
test('QR generator and bundled scanner round-trip a Unicode link', async ({
  page
}) => {
  await open(page, 'note', 'QR fixture 雪')
  const result = await page.evaluate(() => {
    const value = location.href,
      qr = qrcodegen.QrCode.encodeText(value, qrcodegen.QrCode.Ecc.LOW),
      scale = 4,
      size = (qr.size + 8) * scale,
      bytes = new Uint8ClampedArray(size * size * 4).fill(255)
    for (let y = 0; y < qr.size; y++)
      for (let x = 0; x < qr.size; x++)
        if (qr.getModule(x, y))
          for (let dy = 0; dy < scale; dy++)
            for (let dx = 0; dx < scale; dx++) {
              const i =
                (((y + 4) * scale + dy) * size + (x + 4) * scale + dx) * 4
              bytes[i] = bytes[i + 1] = bytes[i + 2] = 0
            }
    return { value, decoded: jsQR(bytes, size, size)?.data }
  })
  expect(result.decoded).toBe(result.value)
})
test('local snapshots require explicit action and protected snapshots contain ciphertext only', async ({
  page
}) => {
  const encrypted = await Vault.seal(
    bundle(),
    await Vault.createSession('fixture passphrase')
  )
  await page.goto('./' + encrypted)
  await page.locator('#vaultUnlockPassphrase').fill('fixture passphrase')
  await page.locator('#vaultUnlock').click()
  await expect(page.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await drawer(page)
  expect(await page.evaluate(() => HashExtras.store('list'))).toEqual([])
  await page
    .getByRole('button', { name: 'Save Local Snapshot', exact: true })
    .click()
  await expect(page.locator('#toast')).toContainText('snapshot saved')
  const items = await page.evaluate(() => HashExtras.store('list'))
  expect(items).toHaveLength(1)
  expect(items[0].protected).toBe(true)
  expect(JSON.stringify(items)).not.toContain('Synthetic private')
  expect(items[0].url).toContain('#vault1.')
})
test('standalone export reopens from disk with bundled modes and no requests', async ({
  page,
  browser
}, testInfo) => {
  await page.goto('./#' + hash(bundle()))
  await drawer(page)
  const dl = page.waitForEvent('download')
  await page
    .getByRole('button', { name: 'Download Standalone HTML', exact: true })
    .click()
  const artifact = await dl,
    file = testInfo.outputPath('standalone.html')
  await artifact.saveAs(file)
  const context = await browser.newContext(),
    local = await context.newPage(),
    requests = [],
    errors = []
  local.on('request', (r) => {
    if (!r.url().startsWith('file:')) requests.push(r.url())
  })
  local.on('pageerror', (e) => errors.push(e.message))
  await local.goto(pathToFileURL(file).href)
  await expect(local.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await drawer(local)
  await local.getByLabel('Canvas View').selectOption('markdown')
  await expect(local.locator('.markdown-preview')).toContainText(
    'Synthetic private key fixture'
  )
  expect(errors).toEqual([])
  expect(requests).toEqual([])
  await context.close()
})
test('safe Markdown, diagram and JSON rendering never execute source markup', async ({
  page
}) => {
  await open(
    page,
    'markdown',
    '# Title\n<img src=x onerror=alert(1)>\n[bad](javascript:alert(1))\n| A | B |\n| --- | --- |\n| 1 | 2 |'
  )
  await expect(
    page.locator('.markdown-preview img,.markdown-preview script')
  ).toHaveCount(0)
  await expect(page.locator('.markdown-preview a')).toHaveCount(0)
  await expect(page.locator('.markdown-preview table')).toBeVisible()
  await drawer(page)
  await page.getByLabel('Canvas View').selectOption('diagram')
  await expect(page.locator('#workspacePane')).toContainText('Use [Input]')
})
for (const width of [320, 768, 1024, 1440])
  test(`expanded grid and drawer stay bounded at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page, 'grid', 'Name,Value\nA,2\nB,4')
    await drawer(page)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1
      )
    ).toBe(true)
  })

test('encrypted wipe keeps remaining notes encrypted; wiping a sole note clears the hash', async ({
  page
}) => {
  await clipboard(page)
  const key = await Vault.createSession('wipe fixture'),
    encrypted = await Vault.seal(bundle(), key)
  await page.goto('./' + encrypted)
  await page.locator('#vaultUnlockPassphrase').fill('wipe fixture')
  await page.locator('#vaultUnlock').click()
  await expect(page.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await drawer(page)
  page.once('dialog', (d) => d.accept())
  await page
    .getByRole('button', { name: 'Copy Decrypted & Wipe Active', exact: true })
    .click()
  await expect(page.locator('#editor')).toHaveValue('Keep this text')
  const remaining = await Vault.open(
    await Vault.parseEnvelope(new URL(page.url()).hash),
    key
  )
  expect(remaining.data.notes).toHaveLength(1)
  expect(JSON.stringify(remaining)).not.toContain('Synthetic private')
  page.once('dialog', (d) => d.accept())
  await page
    .getByRole('button', { name: 'Copy Decrypted & Wipe Active', exact: true })
    .click()
  await expect(page.locator('#editor')).toHaveValue('')
  await expect(page).not.toHaveURL(/#./)
})

test('two real tabs detect divergence without sharing text until explicit comparison', async ({
  context
}) => {
  const left = await context.newPage(),
    right = await context.newPage(),
    url = './#' + hash(bundle())
  await left.goto(url)
  await right.goto(url)
  await expect(left.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await expect(right.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await left.locator('#editor').fill('A newer revision')
  await expect(left).not.toHaveURL(new RegExp(hash(bundle()) + '$'))
  await drawer(right)
  await expect(
    right.getByRole('button', { name: 'Compare Other Tab', exact: true })
  ).toBeVisible()
  await expect(right.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  left.once('dialog', (d) => d.accept())
  await right
    .getByRole('button', { name: 'Compare Other Tab', exact: true })
    .click()
  await expect(
    right.getByRole('dialog', { name: 'Compare With Active Note' })
  ).toBeVisible()
  await right.getByRole('button', { name: 'Open Diff', exact: true }).click()
  await expect(right.locator('#diffLeft')).toHaveValue(
    'Synthetic private key fixture'
  )
  await expect(right.locator('#diffRight')).toHaveValue('A newer revision')
  expect(decode(right.url()).data.notes).toHaveLength(3)
})

test('camera requests stay explicit and tracks stop when HashBeam closes', async ({
  page
}) => {
  await page.addInitScript(() => {
    window.cameraRequests = 0
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          window.cameraRequests++
          const canvas = document.createElement('canvas')
          canvas.width = 20
          canvas.height = 20
          const context = canvas.getContext('2d')
          context.fillRect(0, 0, 20, 20)
          window.fixtureStream = canvas.captureStream(5)
          return window.fixtureStream
        }
      }
    })
  })
  await open(page, 'note', 'camera fixture')
  await drawer(page)
  expect(await page.evaluate(() => window.cameraRequests)).toBe(0)
  await page
    .getByRole('button', { name: 'HashBeam · QR Generate / Scan', exact: true })
    .click()
  expect(await page.evaluate(() => window.cameraRequests)).toBe(0)
  await page
    .getByRole('button', { name: 'Start Camera Scan', exact: true })
    .click()
  await expect.poll(() => page.evaluate(() => window.cameraRequests)).toBe(1)
  await page
    .getByRole('dialog', { name: 'HashBeam' })
    .getByRole('button', { name: 'Close', exact: true })
    .click()
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.fixtureStream.getTracks().every((t) => t.readyState === 'ended')
      )
    )
    .toBe(true)
})

test('QR image import rejects executable links and requires explicit import', async ({
  page
}) => {
  await open(page, 'note', 'Scanner fixture')
  await drawer(page)
  await page
    .getByRole('button', { name: 'HashBeam · QR Generate / Scan', exact: true })
    .click()
  const png = await page
    .locator('.qr-preview')
    .evaluate((canvas) => canvas.toDataURL('image/png').split(',')[1])
  await page.getByLabel('Scan QR Image').setInputFiles({
    name: 'fixture.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64')
  })
  await expect(page.getByLabel('Decoded Link')).toHaveValue(/^http:/)
  await expect(page.locator('#editor')).toHaveValue('Scanner fixture')
  await page
    .getByLabel('Decoded Link')
    .evaluate((input) => (input.value = 'javascript:alert(1)#payload'))
  await page
    .getByRole('button', { name: 'Import Reviewed Link', exact: true })
    .click()
  await expect(page.locator('#toast')).toContainText('HTTP(S)')
  await expect(page.getByRole('dialog', { name: 'HashBeam' })).toBeVisible()
})

test('new grid and regex canvases load from the offline service-worker cache', async ({
  page,
  context
}) => {
  await open(page, 'grid', 'Name,Value\nA,2')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, {
          once: true
        })
      )
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByLabel('Row 2 Column 2')).toHaveValue('2')
  await drawer(page)
  await page.getByLabel('Canvas View').selectOption('regex')
  await expect(page.getByLabel('Pattern', { exact: true })).toBeVisible()
})

test('slides, mindmap, chart and JSON views preserve canonical text', async ({
  page
}) => {
  const source = '# First\nVisible\n---\n# Second\n???\nSpeaker fixture'
  await open(page, 'slides', source)
  await expect(page.locator('.markdown-preview')).toContainText('First')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.markdown-preview')).toContainText('Second')
  await expect(page.locator('.markdown-preview details')).toContainText(
    'Speaker fixture'
  )
  expect(decode(page.url()).data).toBe(source)
  await open(page, 'outline', '# Root\n## Child\n  - Leaf')
  await page
    .getByRole('button', { name: 'Toggle Outline / Mindmap', exact: true })
    .click()
  await expect(
    page.locator('svg[aria-label="Outline Mindmap"] path').first()
  ).toBeAttached()
  await open(page, 'chart', 'Name,Value\nA,-2\nB,4')
  await expect(page.locator('svg rect')).toHaveCount(2)
  await page.getByLabel('Chart Type').selectOption('Line')
  await expect(page.locator('svg polyline')).toHaveCount(1)
  await open(page, 'json', '{"items":[{"name":"fixture"}]}')
  await page.getByLabel('JSON Pointer').fill('/items/0/name')
  await expect(page.locator('#workspacePane')).toContainText('fixture')
  await page.getByLabel('JSON Source').fill('{bad')
  await expect(page.locator('#workspacePane')).toContainText(
    /JSON|position|property/i
  )
  await drawer(page)
  await page.getByLabel('Canvas View').selectOption('note')
  await expect(page.locator('#editor')).toHaveValue('{bad')
})

test('expiry remains an advisory plaintext hint and never blocks access', async ({
  page
}) => {
  await open(page, 'note', '# Fixture\nText')
  await drawer(page)
  page.once('dialog', (dialog) => dialog.accept('2000-01-01T00:00:00Z'))
  await page
    .getByRole('button', { name: 'Set Advisory Expiry', exact: true })
    .click()
  await expect(page.locator('#editor')).toHaveValue(
    /# expiry-hint: 2000-01-01T00:00:00.000Z/
  )
  await expect(page.locator('#drawer')).toContainText('Expired hint')
  await expect(page.locator('#editor')).toBeEditable()
})

test('protected standalone exports and re-exports never embed decrypted note text', async ({
  page,
  browser
}, testInfo) => {
  const encrypted = await Vault.seal(
    bundle(),
    await Vault.createSession('export fixture')
  )
  await page.goto('./' + encrypted)
  await page.locator('#vaultUnlockPassphrase').fill('export fixture')
  await page.locator('#vaultUnlock').click()
  await expect(page.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await drawer(page)
  const download = page.waitForEvent('download')
  await page
    .getByRole('button', { name: 'Download Standalone HTML', exact: true })
    .click()
  const file = testInfo.outputPath('protected.html')
  await (await download).saveAs(file)
  expect(await fs.readFile(file, 'utf8')).not.toContain(
    'Synthetic private key fixture'
  )
  const local = await browser.newPage()
  await local.goto(pathToFileURL(file).href)
  await expect(local.locator('#vaultPanel')).toBeVisible()
  await local.locator('#vaultUnlockPassphrase').fill('export fixture')
  await local.locator('#vaultUnlock').click()
  await expect(local.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await drawer(local)
  const again = local.waitForEvent('download')
  await local
    .getByRole('button', { name: 'Download Standalone HTML', exact: true })
    .click()
  const second = testInfo.outputPath('protected-again.html')
  await (await again).saveAs(second)
  expect(await fs.readFile(second, 'utf8')).not.toContain(
    'Synthetic private key fixture'
  )
  const reopened = await browser.newPage()
  await reopened.goto(pathToFileURL(second).href)
  await expect(reopened.locator('#vaultPanel')).toBeVisible()
  await reopened.locator('#vaultUnlockPassphrase').fill('export fixture')
  await reopened.locator('#vaultUnlock').click()
  await expect(reopened.locator('#editor')).toHaveValue(
    'Synthetic private key fixture'
  )
  await reopened.close()
  await local.close()
})
