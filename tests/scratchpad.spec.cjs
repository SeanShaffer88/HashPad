const { test, expect } = require('@playwright/test')
const { deflateRawSync, inflateRawSync } = require('node:zlib')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs/promises')
const screenshotPrefix = process.env.SCREENSHOT_PREFIX || 'textarea'

const hash = text => deflateRawSync(Buffer.from(text)).toString('base64url')
const wire = url => JSON.parse(inflateRawSync(Buffer.from(new URL(url).hash.slice(1), 'base64url')).toString())
const payload = (text, extra = {}) => hash(JSON.stringify({ v: 1, mode: 'edit', theme: 'crimson', text, ...extra }))

async function openTools(page) {
  if (await page.locator('#drawerToggle').getAttribute('aria-expanded') !== 'true') await page.locator('#drawerToggle').click()
}
async function ready(page, fragment = '') {
  await page.goto('./' + (fragment ? '#' + fragment : ''))
  await expect(page.locator('#editor')).toBeAttached()
}
async function clipboard(page, fail = false) {
  await page.addInitScript(fail => {
    window.copied = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async text => { if (fail) throw new Error('Denied'); window.copied.push(text) },
    } })
  }, fail)
}

test('legacy hashes preserve Unicode, literal JSON and inline style', async ({ page }) => {
  const text = '# Legacy\n雪 🧪\n{"text":"literal"}'
  await ready(page, hash(text + '\0font-size: 23px; color: rgb(10, 20, 30)'))
  await expect(page.locator('#editor')).toHaveValue(text)
  await expect(page.locator('#editor')).toHaveCSS('font-size', '23px')
  await expect(page).toHaveTitle(/Legacy/)
  await ready(page, hash('{"text":"a JSON snippet, not a document"}'))
  await expect(page.locator('#editor')).toHaveValue('{"text":"a JSON snippet, not a document"}')
})

test('legacy v1 payload imports, saves as compact v2, and reloads without padding', async ({ page }) => {
  await ready(page, payload('# Draft\n雪', { theme: 'paper' }))
  await expect(page.locator('#editor')).toHaveValue('# Draft\n雪')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper')
  await page.locator('#editor').fill('# Updated\nLatest 🧪')
  await expect.poll(() => { try { return wire(page.url()).data } catch { return null } }).toBe('# Updated\nLatest 🧪')
  expect(new URL(page.url()).hash).not.toMatch(/=/)
  expect(wire(page.url())).toEqual({ v: 2, type: 'note', mode: 'edit', theme: 'paper', enc: false, data: '# Updated\nLatest 🧪' })
  await page.reload()
  await expect(page.locator('#editor')).toHaveValue('# Updated\nLatest 🧪')
})

test('raw fragment fallback and malformed percent escape load safely', async ({ page }) => {
  await ready(page, encodeURIComponent('# Plain\nhello world'))
  await expect(page.locator('#editor')).toHaveValue('# Plain\nhello world')
  await ready(page, '%invalid%')
  await expect(page.locator('#editor')).toBeEditable()
})

test('templates append and themes persist through clean-copy and immediate share', async ({ page }) => {
  await clipboard(page)
  await ready(page)
  await openTools(page)
  await page.locator('[data-tpl="prompt"]').click()
  await expect(page.locator('#editor')).toHaveValue(/Goal/)
  await expect(page.locator('#editor')).toHaveValue(/Constraints/)
  await expect(page.locator('#editor')).toHaveValue(/Context/)
  await expect(page.locator('#editor')).toHaveValue(/Output Format/)
  const prompt = await page.locator('#editor').inputValue()
  await page.locator('[data-tpl="links"]').click()
  expect(await page.locator('#editor').inputValue()).toContain(prompt)
  await page.locator('[data-tpl="spec"]').click()
  await expect(page.locator('#editor')).toHaveValue(/Verification/)
  await page.locator('[data-theme-val="gruvbox"]').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'gruvbox')
  await page.locator('#editor').fill('# Fresh\nImmediately shared')
  await page.locator('#copyEditUrl').click()
  await expect.poll(() => page.evaluate(() => window.copied.length)).toBeGreaterThan(0)
  const copied = await page.evaluate(() => window.copied.at(-1))
  expect(wire(copied)).toMatchObject({ data: '# Fresh\nImmediately shared', theme: 'gruvbox', mode: 'edit', enc: false })
  await page.locator('#copyCleanText').click()
  await expect.poll(() => page.evaluate(() => window.copied.at(-1))).toBe('# Fresh\nImmediately shared')
})

test('view links block edits and transforms until Clone & Edit', async ({ page }) => {
  await clipboard(page)
  const text = '# Shared\n[Repo] - https://example.com/path\n<script>alert(1)</script>\njavascript:alert(2)'
  await ready(page, payload(text, { mode: 'view' }))
  await expect(page.locator('#editor')).toBeHidden()
  await expect(page.locator('#viewer')).toBeVisible()
  await expect(page.locator('#viewer')).toContainText('<script>alert(1)</script>')
  await expect(page.locator('#viewer script')).toHaveCount(0)
  await expect(page.locator('#viewer a')).toHaveCount(1)
  await expect(page.locator('#viewer a')).toHaveAttribute('rel', /noopener/)
  if (process.env.SCREENSHOT_DIR) {
    await page.setViewportSize({ width: 320, height: 900 })
    await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR, screenshotPrefix + '-view-320.png'), fullPage: true })
    await page.setViewportSize({ width: 1280, height: 900 })
  }
  await page.keyboard.press('Control+z')
  await openTools(page)
  for (const selector of ['[data-tpl="prompt"]', '[data-tx="trim"]']) await expect(page.locator(selector)).toBeDisabled()
  expect(await page.locator('#editor').inputValue()).toBe(text)
  await page.locator('#cloneEditBtn').click()
  await expect(page.locator('#editor')).toBeVisible()
  await expect(page.locator('#editor')).toBeEditable()
  await expect(page.locator('#editor')).toHaveValue(text)
  await expect.poll(() => wire(page.url()).mode).toBe('edit')
  await page.goBack()
  await expect(page.locator('#viewer')).toBeVisible()
  await expect(page.locator('#viewer')).toHaveText(text)
  await page.goForward()
  await expect(page.locator('#editor')).toBeEditable()
})

test('read-only copy preserves current source and clipboard failure is reported', async ({ page }) => {
  await clipboard(page)
  await ready(page)
  await page.locator('#editor').fill('Newest before debounce')
  await openTools(page)
  await page.locator('#copyViewUrl').click()
  await expect.poll(() => page.evaluate(() => window.copied.length)).toBe(1)
  const copied = await page.evaluate(() => window.copied[0])
  expect(wire(copied)).toMatchObject({ data: 'Newest before debounce', mode: 'view', enc: false })
  await page.goto(copied)
  await expect(page.locator('#viewer')).toHaveText('Newest before debounce')
  await clipboard(page, true)
  await page.reload()
  await openTools(page)
  await page.locator('#copyCleanText').click()
  await expect(page.locator('#toast')).toContainText(/clipboard|copy|denied|failed/i)
  expect(await page.locator('#toast').textContent()).not.toMatch(/copied/i)
})

test('transforms retain invalid JSON and undo programmatic changes', async ({ page }) => {
  await ready(page)
  await openTools(page)
  await page.locator('#text-tools summary').click()
  await page.locator('#editor').fill('  z  \n a \n a ')
  await page.locator('[data-tx="trim"]').click()
  await expect(page.locator('#editor')).toHaveValue('z\na\na')
  await page.locator('[data-tx="sort"]').click()
  await expect(page.locator('#editor')).toHaveValue('a\na\nz')
  await page.locator('[data-tx="dedupe"]').click()
  await expect(page.locator('#editor')).toHaveValue('a\nz')
  await page.locator('[data-tx="undo"]').click()
  await expect(page.locator('#editor')).toHaveValue('a\na\nz')
  await page.locator('#editor').fill('{bad JSON')
  await page.locator('[data-tx="jsonPretty"]').click()
  await expect(page.locator('#editor')).toHaveValue('{bad JSON')
  await expect(page.locator('#toast')).toContainText(/JSON/i)
  await page.locator('#editor').fill('{"b":2,"a":[true]}')
  await page.locator('[data-tx="jsonPretty"]').click()
  await expect(page.locator('#editor')).toHaveValue(JSON.stringify({ b: 2, a: [true] }, null, 2))
  await page.locator('[data-tx="jsonMin"]').click()
  await expect(page.locator('#editor')).toHaveValue('{"b":2,"a":[true]}')
  const escaped = 'line\n"quote"\\path'
  await page.locator('#editor').fill(escaped)
  await page.locator('[data-tx="jsonEscape"]').click()
  await page.locator('[data-tx="jsonUnescape"]').click()
  await expect(page.locator('#editor')).toHaveValue(escaped)
  await page.locator('#editor').fill('a+b.(c)[d]')
  await page.locator('[data-tx="regexEscape"]').click()
  await expect(page.locator('#editor')).toHaveValue('a\\+b\\.\\(c\\)\\[d\\]')
})

test('navigation resets style and prevents pending edits overwriting a loaded pad', async ({ page }) => {
  await page.clock.install()
  await ready(page, hash('Styled\0font-size: 31px'))
  await expect(page.locator('#editor')).toHaveValue('Styled')
  await page.locator('#editor').fill('Pending old pad')
  const next = payload('New pad', { theme: 'paper', mode: 'view' })
  await page.goto('./#' + next)
  await expect(page.locator('#viewer')).toHaveText('New pad')
  await expect(page.locator('#editor')).not.toHaveAttribute('style', /31px/)
  await page.clock.fastForward(2000)
  expect(page.url().split('#')[1]).toBe(next)
  await page.goto('./')
  await expect(page.locator('#editor')).toHaveValue('')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'crimson')
})

for (const width of [320, 768, 1024, 1440]) {
  test(`responsive drawer and keyboard controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const errors = []
    const remote = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()) })
    page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4173/')) remote.push(request.url()) })
    await ready(page, payload('# A Quiet Scratchpad\n\nGoal: Share a concise blueprint.\n\n[Repository] - https://github.com/SeanShaffer88/textarea'))
    await expect(page.locator('#drawer')).toBeHidden()
    await page.locator('#drawerToggle').focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#drawerToggle')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('#copyEditUrl')).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    expect(overflow).toBe(false)
    expect(errors).toEqual([])
    expect(remote).toEqual([])
    if (process.env.SCREENSHOT_DIR) {
      await fs.mkdir(process.env.SCREENSHOT_DIR, { recursive: true })
      await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR, `${screenshotPrefix}-${width}.png`), fullPage: true })
    }
    await page.keyboard.press('Escape')
    await expect(page.locator('#drawerToggle')).toHaveAttribute('aria-expanded', 'false')
    if (process.env.SCREENSHOT_DIR && width === 320) await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR, screenshotPrefix + '-edit-320.png'), fullPage: true })
  })
}

test('offline reload works from a repository subpath', async ({ page, context }) => {
  await ready(page, payload('Offline preserved'))
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect(page.locator('#editor')).toHaveValue('Offline preserved')
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('#editor')).toHaveValue('Offline preserved')
})

test('local disk page loads without module or service worker errors', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href + '#' + payload('Local disk note'))
  await expect(page.locator('#editor')).toHaveValue('Local disk note')
  await openTools(page)
  await page.locator('#text-tools summary').click()
  await page.locator('[data-tx="trim"]').click()
  expect(errors).toEqual([])
})


test('packed pure helper API preserves document modes and deterministic text operations', async () => {
  const scratchpad = require('../dist/scratchpad.js')
  const state = { text: '雪\nhello', mode: 'view', theme: 'paper', style: 'font-size: 20px' }
  expect(scratchpad.decodePayload(scratchpad.encodePayload(state))).toMatchObject(state)
  expect(scratchpad.decodePayload('{"text":"literal JSON"}').text).toBe('{"text":"literal JSON"}')
  expect(scratchpad.applyTextAction('  z\n a ', 'trim')).toBe('z\na')
  expect(scratchpad.applyTextAction('a\na\nb', 'dedupe')).toBe('a\nb')
  expect(() => scratchpad.applyTextAction('{broken}', 'jsonPretty')).toThrow()
  expect(scratchpad.formatLinkBundle('https://example.com\nReference - https://example.org')).toBe('[example.com] - https://example.com\n[Reference] - https://example.org')
})

test('legacy presentation styles survive without CSS network loads', async ({ page }) => {
  const external = []
  page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url()) })
  await ready(page, hash('Styled safely\0font-size: 23px; color: rgb(10, 20, 30); background-image: url(https://example.invalid/track); cursor: url(https://example.invalid/cursor), auto'))
  await expect(page.locator('#editor')).toHaveValue('Styled safely')
  await expect(page.locator('#editor')).toHaveCSS('font-size', '23px')
  await expect(page.locator('#editor')).toHaveCSS('background-image', 'none')
  expect(external).toEqual([])
})



test('total URL counter uses exact warning boundaries', async ({ page }) => {
  const base = 'http://127.0.0.1:4173/textarea/'
  for (const [length, status] of [[1999, 'status-ok'], [2000, 'status-warn'], [6000, 'status-warn'], [6001, 'status-crit']]) {
    const fragment = '!' + 'x'.repeat(length - base.length - 2)
    await ready(page, fragment)
    await expect(page.locator('#editor')).toHaveValue(fragment)
    expect(page.url().length).toBe(length)
    await expect(page.locator('#byteCounter')).toHaveClass(status)
    await expect(page.locator('#byteCounter')).toContainText(length.toLocaleString('en-US'))
  }
})

test('TXT and standalone HTML downloads preserve Unicode and inert text', async ({ page, context }, testInfo) => {
  const text = '# Export\n雪 🧪\n<script>alert(1)</script>'
  await ready(page, payload(text, { theme: 'paper' }))
  await expect(page.locator('#editor')).toHaveValue(text)
  await openTools(page)
  const [plain] = await Promise.all([page.waitForEvent('download'), page.locator('#save-as-text').click()])
  expect(await fs.readFile(await plain.path(), 'utf8')).toBe(text)
  const [html] = await Promise.all([page.waitForEvent('download'), page.locator('#save-as-html').click()])
  const savedPath = testInfo.outputPath('export.html')
  await html.saveAs(savedPath)
  const content = await fs.readFile(savedPath, 'utf8')
  expect(content).not.toMatch(/<script[\s>]/i)
  const exportPage = await context.newPage()
  await exportPage.goto(pathToFileURL(savedPath).href)
  await expect(exportPage.locator('body')).toContainText(text)
  await expect(exportPage.locator('script')).toHaveCount(0)
  await exportPage.close()
})

test('Clear Pad asks confirmation and remains undoable', async ({ page }) => {
  await ready(page, payload('Keep this text'))
  await expect(page.locator('#editor')).toHaveValue('Keep this text')
  await openTools(page)
  await page.locator('#text-tools summary').click()
  page.once('dialog', dialog => dialog.dismiss())
  await page.locator('[data-tx="clear"]').click()
  await expect(page.locator('#editor')).toHaveValue('Keep this text')
  page.once('dialog', dialog => dialog.accept())
  await page.locator('[data-tx="clear"]').click()
  await expect(page.locator('#editor')).toHaveValue('')
  await page.locator('[data-tx="undo"]').click()
  await expect(page.locator('#editor')).toHaveValue('Keep this text')
})

test('packed manifest assets exist and worker cleanup preserves nested scopes', async () => {
  const vm = require('node:vm')
  const manifest = JSON.parse(await fs.readFile(path.resolve(__dirname, '../dist/manifest.json'), 'utf8'))
  for (const icon of manifest.icons) await fs.access(path.resolve(__dirname, '../dist', icon.src))
  expect(manifest.icons.some(icon => icon.sizes === '192x192' && icon.type === 'image/png')).toBe(true)
  const scope = 'https://example.invalid/textarea/'
  const old = 'hashpad-' + scope + '|old'
  const nested = 'hashpad-' + scope + 'other/|old'
  const deleted = []
  const events = {}
  let activation
  vm.runInNewContext(await fs.readFile(path.resolve(__dirname, '../dist/sw.js'), 'utf8'), {
    self: { registration: { scope }, addEventListener: (type, fn) => events[type] = fn, clients: { claim: async () => {} } },
    caches: { keys: async () => [old, nested, 'unrelated-cache'], delete: async key => { deleted.push(key); return true } },
    URL,
  })
  events.activate({ waitUntil: promise => activation = promise })
  await activation
  expect(deleted).toEqual([old])
})
