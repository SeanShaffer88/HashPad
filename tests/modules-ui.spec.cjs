const { test, expect } = require('@playwright/test')
const { deflateRawSync, inflateRawSync } = require('node:zlib')
const path = require('node:path')
const fs = require('node:fs/promises')
const passphrase = 'Synthetic vault phrase 456! 雪'
const doc = (type, data, extra = {}) => ({ v: 2, type, mode: 'edit', theme: 'crimson', enc: false, data, ...extra })
const hash = value => deflateRawSync(Buffer.from(JSON.stringify(value))).toString('base64url')
const wire = url => JSON.parse(inflateRawSync(Buffer.from(new URL(url).hash.replace(/^#(?:vault1\.)?/, ''), 'base64url')).toString())
const DELIMITER = '\n---HASHPAD_DIFF---\n'
async function tools(page) {
  if (await page.locator('#drawerToggle').getAttribute('aria-expanded') !== 'true') await page.locator('#drawerToggle').click()
}
async function selectType(page, type) {
  await tools(page)
  await page.locator(`button[data-workspace="${type}"]`).click()
  await expect(page.locator('body')).toHaveAttribute('data-workspace', type)
}
async function open(page, type = 'note', data = '', extra = {}) {
  await page.goto('./#' + hash(doc(type, data, extra)))
  await expect(page.locator('body')).toHaveAttribute('data-workspace', type)
}
async function protect(page) {
  await tools(page)
  await page.locator('#vaultProtect').click()
  await expect(page.locator('#vaultDialog')).toBeVisible()
  await page.locator('#vaultPassphrase').fill(passphrase)
  await page.locator('#vaultConfirm').fill(passphrase)
  await page.locator('#vaultSubmit').click()
  await expect(page.locator('#vaultDialog')).not.toBeVisible()
  await expect(page).toHaveURL(/#vault1\./)
}
async function unlock(page, password = passphrase) {
  await page.locator('#vaultUnlockPassphrase').fill(password)
  await page.locator('#vaultUnlock').click()
}
async function clipboard(page, { unavailable = false } = {}) {
  await page.addInitScript(unavailable => {
    window.clipboardWrites = []
    window.holdClipboard = false
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => {
      if (unavailable) throw new Error('Synthetic denied')
      if (window.holdClipboard) await new Promise((resolve, reject) => { window.rejectClipboard = reject })
      window.clipboardWrites.push(text)
    } } })
  }, unavailable)
}
async function screenshot(page, name, width = 1440) {
  if (!process.env.SCREENSHOT_DIR) return
  await fs.mkdir(process.env.SCREENSHOT_DIR, { recursive: true })
  await page.setViewportSize({ width, height: 900 })
  await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR, `hashpad-modules-${name}-${width}.png`), fullPage: true })
}

test('one buffer survives every interpretation and serializes source without caches or IDs', async ({ page }) => {
  const source = '# Shared 雪\n- [ ] First\n===\n$45 * 3 + 12%'
  await open(page, 'note', source)
  await expect(page.locator('#editor')).toHaveValue(source)
  await screenshot(page, 'note', 320)
  await screenshot(page, 'note', 1440)
  for (const type of ['diff', 'calc', 'board', 'note']) {
    await selectType(page, type)
    expect(wire(page.url())).toEqual(doc(type, source))
  }
  await expect(page.locator('#editor')).toHaveValue(source)
  await expect(page.locator('#viewSuggestion')).toBeVisible()
})

test('Diff edits share the same source and preserve separators and inert output', async ({ page }) => {
  const before = '<script>literal</script>\nunchanged'
  const after = 'Changed\nunchanged'
  await open(page, 'diff', before + DELIMITER + after)
  await expect(page.locator('#diffLeft')).toHaveValue(before)
  await expect(page.locator('#diffRight')).toHaveValue(after)
  await expect(page.locator('#diffResult')).toContainText('1 added')
  await expect(page.locator('#diffResult')).toContainText('1 removed')
  await expect(page.locator('#diffResult script')).toHaveCount(0)
  await page.locator('#diffRight').fill('Revised')
  await selectType(page, 'note')
  await expect(page.locator('#editor')).toHaveValue(before + DELIMITER + 'Revised')
  await open(page, 'diff', 'Unsplit')
  await page.locator('#diffLeft').fill('Changed left only')
  await selectType(page, 'note')
  await expect(page.locator('#editor')).toHaveValue('Changed left only')
  await open(page, 'diff', 'Before\n===\nAfter')
  await page.locator('#diffRight').fill('Updated')
  await selectType(page, 'note')
  await expect(page.locator('#editor')).toHaveValue('Before\n===\nUpdated')
})

test('Calc renders confirmed arithmetic and persists base settings only in source', async ({ page }) => {
  await open(page, 'calc', '$45 * 3 + 12%\n1440px in rem\n16MB in bytes\n16MiB in bytes')
  await expect(page.locator('#calcResults')).toContainText('$151.20')
  await expect(page.locator('#calcResults')).toContainText('90 rem')
  await expect(page.locator('#calcResults')).toContainText('16000000 bytes')
  await page.locator('#calcBasePx').fill('32')
  await page.locator('#calcBasePx').press('Tab')
  await expect(page.locator('#calcResults')).toContainText('45 rem')
  await selectType(page, 'note')
  await expect(page.locator('#editor')).toHaveValue(/^# rem-base: 32\n/)
  expect(wire(page.url()).data).toContain('# rem-base: 32')
  expect(Object.keys(wire(page.url())).sort()).toEqual(['data', 'enc', 'mode', 'theme', 'type', 'v'])
  await selectType(page, 'calc')
  await expect(page.locator('#calcBasePx')).toHaveValue('32')
  await page.locator('#calcSource').fill('# rem-base: 20\n1440px in rem')
  await expect(page.locator('#calcResults')).toContainText('72 rem')
  await page.locator('#calcSource').fill('# rem-base: 20\n# rem-base: 32\n1440px in rem')
  await expect(page.locator('#calcResults')).toContainText(/directive|conflict|duplicate/i)
})

test('Board edits Markdown source, preserves prose, and guards view mode', async ({ page }) => {
  const source = '# Plan\nIntro stays.\n\n## Todo\n- [ ] First\n\n## Doing\n- [ ] Second\n\n## Done\n- [x] Third\n\nFooter stays.'
  await open(page, 'board', source)
  await page.locator('[data-board-action="check"]').first().check()
  await selectType(page, 'note')
  await expect(page.locator('#editor')).toHaveValue(source.replace('- [ ] First', '- [x] First'))
  await selectType(page, 'board')
  await page.locator('#boardTaskInput').fill('New <script>literal</script>')
  await page.locator('#boardAddTask').click()
  await expect(page.locator('#boardTasks')).toContainText('New <script>literal</script>')
  await expect(page.locator('#boardTasks script')).toHaveCount(0)
  page.once('dialog', dialog => dialog.dismiss())
  await page.locator('[data-board-action="delete"]').first().click()
  await expect(page.locator('#boardTasks')).toContainText('First')
  await page.locator('#boardLayout').selectOption('kanban')
  await page.locator('[data-board-action="done"]').first().click()
  await selectType(page, 'note')
  const moved = await page.locator('#editor').inputValue()
  expect(moved).toContain('Intro stays.')
  expect(moved).toContain('Footer stays.')
  expect(moved).toContain('- [x] First')
  await open(page, 'board', source, { mode: 'view' })
  await expect(page.locator('#boardAddTask')).toHaveCount(0)
  await expect(page.locator('[data-board-action="check"]').first()).toBeDisabled()
  await expect(page.locator('[data-board-action="delete"]')).toHaveCount(0)
})

test('Vault encrypt-and-copy leaves local content unlocked, then Lock Now scrubs and restores latest edits', async ({ page }) => {
  await clipboard(page)
  const secret = '# SYNTHETIC SECRET TITLE\nPrivate test content 雪'
  await open(page, 'note', secret)
  await protect(page)
  await expect(page.locator('#editor')).toBeVisible()
  await expect(page.locator('#editor')).toHaveValue(secret)
  await expect(page).toHaveTitle('HashVault — Protected Workspace')
  await expect(page.locator('#vaultPassphrase')).toHaveValue('')
  await expect(page.locator('#vaultConfirm')).toHaveValue('')
  await expect.poll(() => page.evaluate(() => window.clipboardWrites.length)).toBe(1)
  expect(await page.evaluate(() => window.clipboardWrites[0])).toContain('#vault1.')
  expect(JSON.stringify(wire(page.url()))).not.toContain(secret)
  const originalIV = wire(page.url()).data.iv
  await page.locator('#editor').fill(secret + '\nLatest pending edit')
  await page.locator('#vaultLock').click()
  await expect(page.locator('#vaultPanel')).toBeVisible()
  expect(wire(page.url()).data.iv).not.toBe(originalIV)
  await expect(page.locator('#editor')).toHaveValue('')
  await expect(page.locator('#viewer')).toHaveText('')
  await expect(page.locator('#workspacePane')).toHaveText('')
  await expect(page.locator('#copyFallbackText')).toHaveValue('')
  await expect(page.locator('button[data-workspace="note"]')).toBeDisabled()
  await page.keyboard.press('Escape')
  await screenshot(page, 'vault-locked', 320)
  await screenshot(page, 'vault-locked', 1440)
  await unlock(page, 'Wrong synthetic password')
  await expect(page.locator('#vaultPanel')).toBeVisible()
  await expect(page.locator('#toast')).toContainText('Could not unlock this link.')
  await unlock(page)
  await expect(page.locator('#editor')).toHaveValue(secret + '\nLatest pending edit')
  await screenshot(page, 'vault-unlocked', 1440)
  await screenshot(page, 'vault-unlocked', 320)
  await page.reload()
  await expect(page.locator('#vaultPanel')).toBeVisible()
  await expect(page.locator('#editor')).toHaveValue('')
})

test('protected view links and clones remain encrypted with current data', async ({ page }) => {
  await clipboard(page)
  await open(page, 'calc', '$45 * 3 + 12%')
  await protect(page)
  await page.locator('#copyViewUrl').click()
  await expect.poll(() => page.evaluate(() => window.clipboardWrites.length)).toBe(2)
  const viewURL = await page.evaluate(() => window.clipboardWrites.at(-1))
  expect(wire(viewURL)).toMatchObject({ v: 2, type: 'calc', mode: 'view', enc: true })
  await page.goto(viewURL)
  await expect(page.locator('#vaultPanel')).toBeVisible()
  await unlock(page)
  await expect(page.locator('#calcResults')).toContainText('$151.20')
  await expect(page.locator('#calcSource')).not.toBeEditable()
  await page.locator('#cloneEditBtn').click()
  await expect(page.locator('#calcSource')).toBeEditable()
  await expect.poll(() => wire(page.url()).mode).toBe('edit')
  expect(new URL(page.url()).hash).toMatch(/^#vault1\./)
})

test('protected decrypted copy requires confirmation and rejected clipboard work cannot revive plaintext after lock', async ({ page }) => {
  await clipboard(page)
  await open(page, 'note', 'SYNTHETIC PRIVATE COPY')
  await protect(page)
  page.once('dialog', dialog => dialog.dismiss())
  await page.locator('#copyCleanText').click()
  expect(await page.evaluate(() => window.clipboardWrites.length)).toBe(1)
  await page.evaluate(() => { window.holdClipboard = true })
  page.once('dialog', dialog => dialog.accept())
  await page.locator('#copyCleanText').click()
  await expect.poll(() => page.evaluate(() => typeof window.rejectClipboard)).toBe('function')
  await page.locator('#vaultLock').click()
  await expect(page.locator('#vaultPanel')).toBeVisible()
  await page.evaluate(() => window.rejectClipboard(new Error('Synthetic delayed clipboard denial')))
  await expect(page.locator('#copyFallback')).not.toBeVisible()
  await expect(page.locator('#copyFallbackText')).toHaveValue('')
})

test('Vault lock failure retains recoverable content and never writes a plaintext URL', async ({ page }) => {
  await clipboard(page)
  await page.addInitScript(() => {
    const prototype = Object.getPrototypeOf(crypto.subtle), original = prototype.encrypt
    prototype.encrypt = function(...args) { return window.failEncryption ? Promise.reject(new Error('Synthetic encryption failure')) : original.apply(this, args) }
  })
  await open(page, 'note', 'SYNTHETIC FAILSAFE NOTE')
  await protect(page)
  const oldURL = page.url()
  await page.locator('#editor').fill('SYNTHETIC UNSAVED EDIT')
  await page.evaluate(() => { window.failEncryption = true })
  await page.locator('#vaultLock').click()
  await expect(page.locator('#toast')).toContainText(/Could not lock/i)
  await expect(page.locator('#editor')).toHaveValue('SYNTHETIC UNSAVED EDIT')
  expect(page.url()).toBe(oldURL)
  await expect(page.locator('#vaultStatus')).toContainText(/Unlocked/)
})

test('recognized encrypted input fails closed with unavailable crypto and without the vault marker', async ({ page }) => {
  const Vault = require('../dist/vault.js')
  const encrypted = await Vault.seal(doc('note', 'SYNTHETIC LOCKED NOTE'), await Vault.createSession(passphrase))
  await page.addInitScript(() => { Object.defineProperty(crypto, 'subtle', { configurable: true, value: undefined }) })
  await page.goto('./' + encrypted)
  await expect(page.locator('#vaultPanel')).toBeVisible()
  await expect(page.locator('#editor')).toHaveValue('')
  await page.goto('./#' + encrypted.slice('#vault1.'.length))
  await expect(page.locator('#vaultPanel')).toBeVisible()
  await expect(page.locator('#editor')).toHaveValue('')
  await open(page, 'note', 'Ordinary note remains usable')
  await expect(page.locator('#editor')).toBeEditable()
  await tools(page)
  await expect(page.locator('#vaultProtect')).toBeDisabled()
})

for (const type of ['diff', 'calc', 'board']) {
  test(`${type} layout stays bounded at mobile and desktop widths`, async ({ page }) => {
    const source = type === 'diff' ? 'Before\nSame' + DELIMITER + 'After\nSame' : type === 'calc' ? '$45 * 3 + 12%\n1440px in rem\n16MB in bytes' : '# Delivery\n## Todo\n- [ ] Test offline\n## Doing\n- [ ] Review source\n## Done\n- [x] Prepare mockup'
    const errors = [], remote = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()) })
    page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4187/')) remote.push(request.url()) })
    await open(page, type, source)
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
      await screenshot(page, type, width)
    }
    expect(errors).toEqual([])
    expect(remote).toEqual([])
  })
}

test('Board native drag moves owned cards, rejects external drops, and remains undoable', async ({ page }) => {
  const source = '# Delivery\n## Todo\n- [ ] Drag me\n## Doing\n- [ ] Other\n## Done\n'
  await open(page, 'board', source)
  await page.locator('#boardLayout').selectOption('kanban')
  const card = page.locator('.board-task').filter({ hasText: 'Drag me' })
  const id = await card.getAttribute('data-task-id')
  const target = page.locator('#boardTasks > section').filter({ has: page.getByRole('heading', { name: 'Done', exact: true }) })
  const transfer = await page.evaluateHandle(({ id }) => {
    const value = new DataTransfer()
    value.setData('application/x-hashpad-task', JSON.stringify({ id, revision: id.split('-').at(-1) }))
    return value
  }, { id })
  await target.dispatchEvent('drop', { dataTransfer: transfer })
  await expect(card).toBeVisible()
  await card.dragTo(target)
  await expect(target).toContainText('Drag me')
  await page.keyboard.press('Control+z')
  const todo = page.locator('#boardTasks > section').filter({ has: page.getByRole('heading', { name: 'Todo', exact: true }) })
  await expect(todo).toContainText('Drag me')
  await selectType(page, 'note')
  await expect(page.locator('#editor')).toHaveValue(source)
})

test('an unlock completing after navigation cannot restore old plaintext', async ({ page }) => {
  const Vault = require('../dist/vault.js')
  const encrypted = await Vault.seal(doc('note', 'SYNTHETIC OLD PRIVATE SOURCE'), await Vault.createSession(passphrase))
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const original = HashVault.unlock
      HashVault.unlock = async (...args) => {
        const result = await original(...args)
        await new Promise(resolve => { window.releaseUnlock = resolve })
        return result
      }
    })
  })
  await page.goto('./' + encrypted)
  await unlock(page)
  await expect.poll(() => page.evaluate(() => typeof window.releaseUnlock)).toBe('function')
  await page.goto('./#' + hash(doc('note', 'New public document')))
  await expect(page.locator('#editor')).toHaveValue('New public document')
  await page.evaluate(async () => { window.releaseUnlock(); await Promise.resolve(); await Promise.resolve() })
  await expect(page.locator('#editor')).toHaveValue('New public document')
  expect(page.url()).not.toContain('#vault1.')
  await expect(page.locator('#vaultPanel')).not.toBeVisible()
})

test('unlocked non-Note source has a valid undo baseline', async ({ page }) => {
  await clipboard(page)
  const source = '## Todo\n- [ ] Original task'
  await open(page, 'board', source)
  await protect(page)
  await page.reload()
  await unlock(page)
  await expect(page.locator('#boardTasks')).toContainText('Original task')
  await page.locator('#boardTaskInput').fill('Added task')
  await page.locator('#boardAddTask').click()
  await expect(page.locator('#boardTasks')).toContainText('Added task')
  await page.keyboard.press('Control+z')
  await expect(page.locator('#boardTasks')).toContainText('Original task')
  await expect(page.locator('#boardTasks')).not.toContainText('Added task')
  await selectType(page, 'note')
  await expect(page.locator('#editor')).toHaveValue(source)
})

test('own plaintext output enforces the same encoded URL bound as the loader', async ({ page }) => {
  const source = require('node:crypto').randomBytes(1600000).toString('base64')
  await open(page, 'note', 'Keep original URL until a valid save')
  const oldURL = page.url()
  await page.locator('#editor').fill(source)
  await expect(page.locator('#toast')).toContainText(/Could not save|limit|too long/i)
  expect(page.url()).toBe(oldURL)
  await expect(page.locator('#editor')).toHaveValue(source)
})

test('large recognized encrypted wrappers without a marker never become raw notes', async ({ page }) => {
  const envelope = { v: 2, type: 'note', mode: 'edit', theme: 'crimson', enc: true, data: {
    salt: Buffer.alloc(16).toString('base64url'), iv: Buffer.alloc(12).toString('base64url'), ciphertext: 'A'.repeat(4100000),
  } }
  await page.goto('./#' + hash(envelope))
  await expect(page.locator('#vaultPanel')).toBeVisible()
  await expect(page.locator('#editor')).toHaveValue('')
})

test('critical contrast stays readable across all three themes', async ({ page }) => {
  const luminance = rgb => {
    const channels = rgb.match(/[\d.]+/g).slice(0, 3).map(value => Number(value) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
  }
  const measurements = []
  for (const theme of ['crimson', 'gruvbox', 'paper']) {
    await open(page, 'calc', '1 / 0\n2 + 3', { theme })
    const styles = await page.evaluate(() => ({
      background: getComputedStyle(document.documentElement).backgroundColor,
      error: getComputedStyle(document.querySelector('.calc-error')).color,
      result: getComputedStyle(document.querySelector('.calc-result')).color,
      label: getComputedStyle(document.querySelector('.module-field')).color,
    }))
    const background = luminance(styles.background)
    for (const name of ['error', 'result', 'label']) {
      const foreground = luminance(styles[name])
      const ratio = (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05)
      measurements.push({ theme, role: name, foreground: styles[name], background: styles.background, ratio })
      expect(ratio, `${theme} ${name} contrast`).toBeGreaterThanOrEqual(4.5)
    }
  }
  if (process.env.SCREENSHOT_DIR) await fs.writeFile(path.join(process.env.SCREENSHOT_DIR, 'hashpad-modules-contrast.json'), JSON.stringify(measurements, null, 2))
})
