const { test, expect, firefox, chromium } = require('@playwright/test')
const fs = require('node:fs/promises'),
  path = require('node:path'),
  { deflateRawSync, inflateRawSync } = require('node:zlib')
const Workflow = require('../dist/workflow.js'),
  Clipper = require('../dist/clipper.js')
const document = (data, type = 'note') => ({
  v: 2,
  type,
  mode: 'edit',
  theme: 'crimson',
  enc: false,
  data
})
const fragment = (value) =>
  deflateRawSync(JSON.stringify(value)).toString('base64url')
const wire = (url) =>
  JSON.parse(
    inflateRawSync(
      Buffer.from(new URL(url).hash.slice(1), 'base64url')
    ).toString()
  )
async function open(page, data) {
  await page.goto('./#' + fragment(document(data)))
  await expect(page.locator('#editor')).toHaveValue(data)
}
async function tools(page) {
  if (
    (await page.locator('#drawerToggle').getAttribute('aria-expanded')) !==
    'true'
  )
    await page.locator('#drawerToggle').click()
}
async function mockClipboard(page) {
  await page.addInitScript(() => {
    window.copies = []
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => window.copies.push(text) }
    })
  })
}

test('WFBP formatter keeps exact source in a safe fence and validates share targets', () => {
  const source = '# Goal 雪\n```js\nconst value = "🙂"\n```\n~~~'
  const output = Workflow.toWfbp(document(source), {
    goal: 'Build the fixture'
  })
  expect(output).toContain('# WFBP: Goal 雪\n')
  expect(output).toContain('## Goal\nBuild the fixture')
  expect(output).toContain('## Verification')
  expect(output).toContain('````text\n' + source + '\n````')
  expect(() => Workflow.toWfbp(document('x'.repeat(1000001)))).toThrow()
  for (const target of [
    'javascript:alert(1)',
    'file:///x',
    'https://user:pass@example.com/'
  ])
    expect(() => Workflow.shareBase(target)).toThrow()
  expect(Workflow.shareBase('https://example.com/pad/#old')).toBe(
    'https://example.com/pad/'
  )
  expect(Clipper.bookmarklet('text', Workflow.PUBLIC_URL)).toMatch(
    /^javascript:void\(/
  )
})
test('Copy As WFBP copies only the active note and keeps sibling notes untouched', async ({
  page
}) => {
  await mockClipboard(page)
  const doc = {
    v: 3,
    type: 'workspace',
    mode: 'edit',
    theme: 'crimson',
    enc: false,
    data: {
      id: 'workflow-fixture',
      active: 0,
      notes: [
        {
          id: 'a',
          title: 'Active',
          type: 'note',
          data: '# Active\nImplement fixture'
        },
        {
          id: 'b',
          title: 'Sibling',
          type: 'note',
          data: 'Sibling private fixture'
        }
      ]
    }
  }
  await page.goto('./#' + fragment(doc))
  await tools(page)
  await page.getByRole('button', { name: 'Copy As WFBP', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.copies.length)).toBe(1)
  const copied = await page.evaluate(() => window.copies[0])
  expect(copied).toContain('# WFBP: Active')
  expect(copied).toContain('Implement fixture')
  expect(copied).not.toContain('Sibling private fixture')
  expect(wire(page.url()).data.notes).toHaveLength(2)
})
test('reviewed handoff survives autosave and edits blueprint sections without changing the note', async ({
  page
}) => {
  await mockClipboard(page)
  await open(page, '# Requirements\nOriginal source')
  await page.locator('#editor').fill('# Requirements\nLatest source')
  await page.keyboard.press('Control+k')
  await page.getByLabel('Find Command').fill('Agent Handoff')
  await page.getByRole('button', { name: 'Agent Handoff', exact: true }).click()
  await page.getByLabel('Goal', { exact: true }).fill('Build a working fixture')
  await page
    .getByLabel('Constraints', { exact: true })
    .fill('- Keep existing behavior')
  await page
    .getByRole('button', { name: 'Copy Reviewed WFBP', exact: true })
    .click()
  await expect.poll(() => page.evaluate(() => window.copies.length)).toBe(1)
  const copied = await page.evaluate(() => window.copies[0])
  expect(copied).toContain('## Goal\nBuild a working fixture')
  expect(copied).toContain('Latest source')
  expect(copied).toContain('- Keep existing behavior')
  await expect(page.locator('#editor')).toHaveValue(
    '# Requirements\nLatest source'
  )
})
test('protected WFBP copy requires consent and does not remove encryption', async ({
  page
}) => {
  await mockClipboard(page)
  await open(page, 'Synthetic protected workflow fixture')
  await tools(page)
  await page.locator('#vaultProtect').click()
  await page.locator('#vaultPassphrase').fill('Workflow fixture phrase')
  await page.locator('#vaultConfirm').fill('Workflow fixture phrase')
  await page.locator('#vaultSubmit').click()
  await expect(page).toHaveURL(/#vault1\./)
  await page.evaluate(() => (window.copies = []))
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: 'Copy As WFBP', exact: true }).click()
  expect(await page.evaluate(() => window.copies.length)).toBe(0)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Copy As WFBP', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.copies.length)).toBe(1)
  expect(await page.evaluate(() => window.copies[0])).toContain(
    'Synthetic protected workflow fixture'
  )
  await expect(page).toHaveURL(/#vault1\./)
})
test('desktop adapter creates public share links and skips service-worker registration', async ({
  page,
  context
}) => {
  await mockClipboard(page)
  await page.addInitScript(() => {
    globalThis.HashPadHost = {
      desktop: true,
      shareBaseURL: 'https://textarea-my-b9v.pages.dev/'
    }
  })
  await open(page, 'Native adapter fixture')
  await tools(page)
  await page.locator('#copyEditUrl').click()
  await expect.poll(() => page.evaluate(() => window.copies.length)).toBe(1)
  const copied = await page.evaluate(() => window.copies[0])
  expect(copied).toMatch(/^https:\/\/textarea-my-b9v.pages.dev\/#/)
  expect(wire(copied).data).toBe('Native adapter fixture')
  expect(context.serviceWorkers()).toHaveLength(0)
  expect(await page.evaluate(() => HashPadDesktopHasWork())).toBe(true)
  await page.locator('#editor').fill('')
  expect(await page.evaluate(() => HashPadDesktopHasWork())).toBe(false)
  await page.getByRole('button', { name: '+ Note', exact: true }).click()
  expect(await page.evaluate(() => HashPadDesktopHasWork())).toBe(true)
})
test('clipper setup provides self-contained bookmarklets and a no-network userscript', async ({
  page
}, info) => {
  await open(page, 'Capture fixture')
  await page.keyboard.press('Control+k')
  await page.getByLabel('Find Command').fill('Browser Clipper')
  await page
    .getByRole('button', { name: 'Browser Clipper', exact: true })
    .click()
  await expect(page.getByLabel('Bookmarklet Code')).toHaveValue(
    /^javascript:void\(/
  )
  await expect(
    page.getByRole('link', { name: 'Install Default Userscript', exact: true })
  ).toHaveAttribute('href', Workflow.PUBLIC_URL + 'hashpad-clipper.user.js')
  const download = page.waitForEvent('download')
  await page
    .getByRole('button', { name: 'Download Userscript', exact: true })
    .click()
  const item = await download,
    file = info.outputPath('clipper.user.js')
  await item.saveAs(file)
  const text = await fs.readFile(file, 'utf8')
  expect(text).toContain('@grant        GM_registerMenuCommand')
  expect(text).toContain('@grant        GM_openInTab')
  expect(text).not.toMatch(
    /GM_xmlhttpRequest|@require|@connect|document\.cookie|localStorage/
  )
})

const fixture =
  '<!doctype html><meta charset="utf-8"><title>Capture Fixture 雪</title><section id="selected"><p id="quote">Selected snow 雪 and smile 🙂</p><a href="/one?keep=1">One</a> <a href="https://example.com/two">Two</a> <a href="/one?keep=1">Duplicate</a><a href="javascript:alert(1)">Bad</a><a hidden href="https://example.com/hidden">Hidden</a></section><input type="password" value="never-capture-this"><a href="https://example.com/outside">Outside</a>'
async function sourcePage(browser, baseURL) {
  const context = await browser.newContext(),
    page = await context.newPage()
  await page.route('**/capture-fixture.html*', (route) =>
    route.fulfill({ contentType: 'text/html', body: fixture })
  )
  await page.goto(
    baseURL + 'capture-fixture.html?token=omit-this#omit-fragment'
  )
  return { context, page }
}
async function select(page, id) {
  await page.evaluate((id) => {
    const range = document.createRange()
    range.selectNodeContents(document.getElementById(id))
    const selected = window.getSelection()
    selected.removeAllRanges()
    selected.addRange(range)
  }, id)
}
for (const engine of ['chromium', 'firefox']) {
  test(
    engine +
      ' userscript clips selected text and links without reading forms or source query secrets',
    async ({ baseURL }) => {
      const browser = await { chromium, firefox }[engine].launch()
      const { context, page } = await sourcePage(browser, baseURL)
      try {
        await page.evaluate(() => {
          window.commands = {}
          window.opened = []
          window.GM_registerMenuCommand = (name, fn) =>
            (window.commands[name] = fn)
          window.GM_openInTab = (url) => window.opened.push(url)
        })
        await page.addScriptTag({ content: Clipper.userscript(baseURL) })
        expect(await page.evaluate(() => window.opened.length)).toBe(0)
        expect(
          await page.evaluate(() => Object.keys(window.commands).length)
        ).toBe(2)
        await select(page, 'quote')
        await page.evaluate(() =>
          window.commands['Clip Selection To HashPad']()
        )
        let url = await page.evaluate(() => window.opened.at(-1))
        let doc = wire(url)
        expect(doc.data).toContain('Selected snow 雪 and smile 🙂')
        expect(doc.data).not.toMatch(/token=|omit-fragment|never-capture-this/)
        await select(page, 'selected')
        await page.evaluate(() =>
          window.commands['Clip Selected Links To HashPad']()
        )
        url = await page.evaluate(() => window.opened.at(-1))
        doc = wire(url)
        expect(doc.data).toContain(
          '[One] - ' + new URL('/one?keep=1', baseURL).href
        )
        expect(doc.data).toContain('[Two] - https://example.com/two')
        expect(doc.data).not.toMatch(/Hidden|Outside|javascript:|Duplicate/)
        const target = await context.newPage()
        await target.goto(url)
        await expect(target.locator('#editor')).toHaveValue(doc.data)
      } finally {
        await context.close()
        await browser.close()
      }
    }
  )
  test(
    engine +
      ' bookmarklet reserves a tab and opens the compressed note without navigating the source',
    async ({ baseURL }) => {
      const browser = await { chromium, firefox }[engine].launch()
      const { context, page } = await sourcePage(browser, baseURL)
      try {
        await select(page, 'quote')
        const original = page.url(),
          bookmarklet = Clipper.bookmarklet('text', baseURL)
        await page.evaluate((code) => {
          const link = document.createElement('a')
          link.textContent = 'Run Clipper'
          link.href = code
          link.onmousedown = (e) => e.preventDefault()
          document.body.append(link)
        }, bookmarklet)
        const popupEvent = page.waitForEvent('popup')
        await page
          .getByRole('link', { name: 'Run Clipper', exact: true })
          .click()
        const popup = await popupEvent
        await expect(popup.locator('#editor')).toHaveValue(
          /Selected snow 雪 and smile 🙂/
        )
        expect(page.url()).toBe(original)
        expect(await popup.evaluate(() => window.opener)).toBeNull()
      } finally {
        await context.close()
        await browser.close()
      }
    }
  )
}
test('clipper rejects blocked popups and falls back to a raw text hash without compression', async ({
  page,
  baseURL
}) => {
  await page.route('**/capture-fixture.html*', (route) =>
    route.fulfill({ contentType: 'text/html', body: fixture })
  )
  await page.goto(baseURL + 'capture-fixture.html')
  await page.addScriptTag({
    path: path.resolve(__dirname, '../dist/clipper.js')
  })
  await select(page, 'quote')
  const error = await page.evaluate(async () => {
    const saved = window.open
    window.open = () => null
    try {
      await HashClipper.capture('text', 'https://example.com/')
      return ''
    } catch (error) {
      return error.message
    } finally {
      window.open = saved
    }
  })
  expect(error).toContain('Popup blocked')
  await page.evaluate(() => {
    window.CompressionStream = undefined
    window.opened = []
  })
  await page.evaluate(
    async (target) =>
      HashClipper.capture('text', target, (url) => window.opened.push(url)),
    baseURL
  )
  const url = await page.evaluate(() => window.opened[0])
  expect(new URL(url).hash).toMatch(/^#%23/)
  await page.goto(url)
  await expect(page.locator('#editor')).toHaveValue(
    /Selected snow 雪 and smile 🙂/
  )
})
