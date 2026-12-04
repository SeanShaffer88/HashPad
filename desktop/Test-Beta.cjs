// Real owned WebView2 process qualification. Synthetic notes and isolated profiles only.
const { chromium, expect } = require('@playwright/test'),
  fs = require('node:fs/promises'),
  path = require('node:path'),
  http = require('node:http'),
  { spawn, spawnSync, execFileSync } = require('node:child_process')
const [exeArg, outArg] = process.argv.slice(2)
if (!exeArg || !outArg)
  throw Error('Provide an isolated packaged executable and evidence directory.')
const exe = path.resolve(exeArg),
  out = path.resolve(outArg),
  root = path.dirname(exe),
  adapter = path.join(__dirname, 'Window-Test-Adapter.ps1'),
  results = []
const record = (name, detail) => {
  results.push({ name, status: 'pass', detail })
  console.log('PASS ' + name)
}
function action(pid, verb, extra = []) {
  return JSON.parse(
    execFileSync(
      'pwsh.exe',
      [
        '-NoProfile',
        '-File',
        adapter,
        '-ProcessId',
        String(pid),
        '-ExpectedExecutable',
        exe,
        '-Action',
        verb,
        ...extra
      ],
      { encoding: 'utf8' }
    )
  )
}
async function dialog(pid, title, reply) {
  const exists = () =>
    action(pid, 'Alive').Alive &&
    action(pid, 'DialogInspect').some((d) => d.Title === title)
  await expect.poll(exists, { timeout: 15000 }).toBe(true)
  action(pid, 'DialogReply', ['-DialogTitle', title, '-Reply', reply])
  await expect.poll(exists).toBe(false)
}
let instance, browser, context, page
async function connect() {
  browser = await chromium.connectOverCDP('http://127.0.0.1:48219', {
    noDefaults: true
  })
  context = browser.contexts()[0]
  page = context
    .pages()
    .find((p) => p.url().startsWith('https://hashpad.local/'))
  if (!page) throw Error('No local app page')
  const session = await context.newCDPSession(page)
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await expect(page.locator('#editor')).toBeAttached()
}
async function start() {
  instance = spawn(exe, ['--tray', '--test-port', '48219'], {
    windowsHide: true,
    stdio: 'ignore',
    env: {...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--use-fake-device-for-media-stream'}
  })
  await expect
    .poll(
      async () => {
        try {
          return (await fetch('http://127.0.0.1:48219/json/version')).ok
        } catch {
          return false
        }
      },
      { timeout: 20000 }
    )
    .toBe(true)
  expect(action(instance.pid, 'Alive').Alive).toBe(true)
  await connect()
}
async function tools() {
  if (
    (await page.locator('#drawerToggle').getAttribute('aria-expanded')) !==
    'true'
  )
    await page.locator('#drawerToggle').click()
}
async function exit() {
  action(instance.pid, 'Exit')
  await dialog(instance.pid, 'Exit HashPad?', 'Yes')
  await expect
    .poll(() => action(instance.pid, 'Alive').Alive, { timeout: 15000 })
    .toBe(false)
  await browser.close().catch(() => {})
  browser = null
}
;(async () => {
  await fs.mkdir(out, { recursive: true })
  const invalid = [
    [],
    ['--unknown'],
    ['--test-port'],
    ['--test-port', '-4294919077'],
    ['--test-port', '+48219'],
    ['--test-port', ' 48219'],
    ['--test-port', '0'],
    ['--test-port', '1023'],
    ['--test-port', '65536'],
    ['--test-port', '99999999999999999999'],
    ['--test-port', '48219x'],
    ['--test-port', '48219', '--test-port', '48220']
  ]
  for (const args of invalid.slice(1)) {
    const r = spawnSync(exe, args, {
      windowsHide: true,
      timeout: 5000,
      encoding: 'utf8'
    })
    expect(r.status, args.join(' ')).toBe(2)
  }
  record(
    'Eleven malformed CLI inputs fail with exit 2 before opening a browser'
  )
  const probe = spawnSync(exe, ['--probe-runtime'], {
    windowsHide: true,
    timeout: 5000,
    encoding: 'utf8'
  })
  expect(probe.status).toBe(0)
  expect(probe.stdout).toMatch(/\d+\.\d+\.\d+\.\d+/)
  record('Runtime probe succeeds without opening a window', probe.stdout.trim())
  try {
    await start()
    expect(action(instance.pid, 'Inspect').Visible).toBe(false)
    action(instance.pid, 'Show')
    await expect(page.locator('#editor')).toBeVisible()
    record('Fresh portable copy starts hidden and restores the real editor')
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await context.setOffline(true)
    await page.locator('#editor').fill('# Beta Fixture 雪\nSynthetic source 🙂')
    await tools()
    await expect(page.getByLabel('Canvas View').locator('option')).toHaveCount(
      12
    )
    for (const type of [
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
      'chart',
      'note'
    ]) {
      await page.getByLabel('Canvas View').selectOption(type)
      await page.getByLabel('Canvas View').selectOption('note')
      await expect(page.locator('#editor')).toHaveValue(
        '# Beta Fixture 雪\nSynthetic source 🙂'
      )
    }
    record(
      'All twelve canvases load offline and preserve the shared Unicode source'
    )
    await page.locator('#editor').fill('Undo fixture')
    await page.locator('#editor').press('Control+z')
    await expect(page.locator('#editor')).not.toHaveValue('Undo fixture')
    record('Editor keyboard undo remains usable')
    await page
      .locator('#editor')
      .fill('# Recovery Fixture 雪\nLast sealed source 🙂')
    await expect.poll(() => page.url().includes('#')).toBe(true)
    await page.evaluate(() => {
      window.testCopies = []
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (t) => window.testCopies.push(t) }
      })
    })
    await page.locator('#copyEditUrl').click()
    await expect
      .poll(() => page.evaluate(() => window.testCopies.length))
      .toBe(1)
    expect(await page.evaluate(() => window.testCopies[0])).toMatch(
      /^https:\/\/textarea-my-b9v.pages.dev\/#/
    )
    await page
      .getByRole('button', { name: 'Copy As WFBP', exact: true })
      .click()
    await expect
      .poll(() => page.evaluate(() => window.testCopies.length))
      .toBe(2)
    expect(await page.evaluate(() => window.testCopies[1])).toContain(
      'Last sealed source 🙂'
    )
    record('Public sharing and WFBP work without touching the real clipboard')
    action(instance.pid, 'Exit')
    await dialog(instance.pid, 'Exit HashPad?', 'No')
    expect(action(instance.pid, 'Alive').Alive).toBe(true)
    await expect(page.locator('#editor')).toHaveValue(
      '# Recovery Fixture 雪\nLast sealed source 🙂'
    )
    record('Exit cancellation retains the complete active session')
    const old = page.url()
    await page.reload().catch(() => {})
    await expect(page.locator('#editor')).toHaveValue(
      '# Recovery Fixture 雪\nLast sealed source 🙂'
    )
    expect(page.url()).toBe(old)
    await page.evaluate(() => location.assign('https://hashpad.local/app.js'))
    await expect(page.locator('#editor')).toBeVisible()
    record('Destructive reload and local asset navigation are blocked')
    action(instance.pid, 'ResizeSmall')
    await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThan(500)
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1
        )
      )
      .toBe(true)
    expect(action(instance.pid, 'ResizeLarge').ClientWidth).toBeGreaterThan(
      1000
    )
    action(instance.pid, 'Tools')
    await expect
      .poll(() => page.evaluate(() => innerWidth))
      .toBeGreaterThan(1000)
    record('Native resizing keeps the canvas bounded at small and large sizes')
    for (let i = 0; i < 8; i++) {
      action(instance.pid, 'Hide')
      action(instance.pid, 'Show')
    }
    action(instance.pid, 'Minimize')
    action(instance.pid, 'Restore')
    action(instance.pid, 'TrayRecreate')
    await expect(page.locator('#editor')).toHaveValue(
      '# Recovery Fixture 雪\nLast sealed source 🙂'
    )
    record(
      'Repeated hide/show, minimize/restore and Explorer tray-recreation notification preserve work'
    )
    if (action(instance.pid, 'ProbeHotkey').HotkeyAvailable) {
      action(instance.pid, 'ToggleHotkey')
      expect(action(instance.pid, 'ProbeHotkey').HotkeyAvailable).toBe(false)
      action(instance.pid, 'ToggleHotkey')
      expect(action(instance.pid, 'ProbeHotkey').HotkeyAvailable).toBe(true)
      record('Global shortcut registration is temporary and cleans up')
    } else
      results.push({
        name: 'Global shortcut collision-safe test',
        status: 'not-run',
        detail: 'Shortcut owned by another application'
      })
    const other = spawn(exe, ['--tray'], { windowsHide: true, stdio: 'ignore' })
    expect(await new Promise((r) => other.once('exit', r))).toBe(0)
    expect(action(instance.pid, 'Alive').Alive).toBe(true)
    record('Second launch reuses the existing instance')
    await context.setOffline(false)
    let hits = 0
    const sink = http.createServer((req, res) => {
      hits++
      console.log('Unexpected request', req.method, req.url)
      res.end('blocked fixture')
    })
    sink.on('upgrade', (req, socket) => {
      hits++
      console.log('Unexpected WebSocket', req.url)
      socket.destroy()
    })
    await new Promise((r) => sink.listen(0, '127.0.0.1', r))
    const url = 'http://127.0.0.1:' + sink.address().port
    try {
      const violations = await page.evaluate(async (url) => {
        const seen = []
        document.addEventListener('securitypolicyviolation', (e) =>
          seen.push(e.violatedDirective)
        )
        await Promise.all([
          fetch(url).catch(() => {}),
          new Promise((r) => {
            const w = new WebSocket(url.replace('http:', 'ws:'))
            w.onerror = r
            w.onopen = () => {
              w.close()
              r()
            }
            setTimeout(r, 1000)
          }),
          new Promise((r) => {
            const blob = new Blob(
                [
                  `fetch(${JSON.stringify(url)}).then(()=>postMessage('unexpected')).catch(()=>postMessage('blocked'))`
                ],
                { type: 'text/javascript' }
              ),
              uri = URL.createObjectURL(blob),
              worker = new Worker(uri)
            worker.onmessage = () => {
              worker.terminate()
              URL.revokeObjectURL(uri)
              r()
            }
            worker.onerror = () => {
              worker.terminate()
              URL.revokeObjectURL(uri)
              r()
            }
            setTimeout(() => {
              worker.terminate()
              URL.revokeObjectURL(uri)
              r()
            }, 1000)
          })
        ])
        await new Promise((r) => setTimeout(r, 50))
        return seen
      }, url)
      expect(hits).toBe(0)
      expect(violations).toContain('connect-src')
      record(
        'CSP blocks fetch, WebSocket and worker network attempts before the owned sink'
      )
    } finally {
      await new Promise((r) => sink.close(r))
    }
    const denied = await page.evaluate(
      () =>
        new Promise((r) =>
          navigator.geolocation.getCurrentPosition(
            () => r('allowed'),
            (e) => r(e.code)
          )
        )
    )
    expect(denied).toBe(1)
    record('Geolocation is denied without exposing coordinates')
    const camera=page.evaluate(async()=>{try{const stream=await navigator.mediaDevices.getUserMedia({video:true});stream.getTracks().forEach(t=>t.stop());return 'unexpected allow'}catch(e){return e.name}})
    await dialog(instance.pid,'HashPad Camera Permission','No')
    expect(await camera).toBe('NotAllowedError')
    record('Deferred camera consent rejects a synthetic camera request without accessing hardware')
    await page.getByLabel('Canvas View').selectOption('regex')
    await page.getByLabel('Canvas View').selectOption('note')
    await expect(page.locator('#editor')).toBeVisible()
    expect(errors).toEqual([])
    record(
      'Worker-based canvas still loads under the native CSP; no page errors'
    )
    await page.locator('#save-as-text').click()
    await dialog(instance.pid, 'Save HashPad Export', 'Cancel')
    await expect(page.locator('#editor')).toHaveValue(
      '# Recovery Fixture 雪\nLast sealed source 🙂'
    )
    record('Cancelling the deferred native export picker preserves source')
    await page.locator('#save-as-text').click()
    await dialog(instance.pid, 'Save HashPad Export', 'Save')
    const exports = path.join(root, 'Data', 'Exports')
    await expect
      .poll(
        async () =>
          (await fs.readdir(exports)).filter((n) => n.endsWith('.txt')).length
      )
      .toBe(1)
    const textFile = (await fs.readdir(exports)).find((n) => n.endsWith('.txt'))
    expect(await fs.readFile(path.join(exports, textFile), 'utf8')).toBe(
      '# Recovery Fixture 雪\nLast sealed source 🙂'
    )
    record('Deferred native TXT export saves exact Unicode content')
    await page.getByRole('button', { name: '+ Note', exact: true }).click()
    await page.locator('#editor').fill('Second beta note')
    await page.locator('#vaultProtect').click()
    await page.locator('#vaultPassphrase').fill('Synthetic beta passphrase')
    await page.locator('#vaultConfirm').fill('Synthetic beta passphrase')
    await page.locator('#vaultSubmit').click()
    await expect(page).toHaveURL(/#vault1\./)
    await page
      .getByRole('button', { name: 'Save Local Snapshot', exact: true })
      .click()
    await expect(page.locator('#toast')).toContainText('Local snapshot saved')
    record('Encrypted multi-note workspace saves an explicit local snapshot')
    await page
      .getByRole('button', { name: 'Download Standalone HTML', exact: true })
      .click()
    await dialog(instance.pid, 'Save HashPad Export', 'Save')
    await expect
      .poll(async () =>
        (await fs.readdir(exports)).includes('HashPad-standalone.html')
      )
      .toBe(true)
    const standalone = await fs.readFile(
      path.join(exports, 'HashPad-standalone.html'),
      'utf8'
    )
    expect(standalone).not.toContain('Second beta note')
    record(
      'Native standalone export preserves encryption and excludes plaintext source'
    )
    const sealed = page.url()
    const cdp = await context.newCDPSession(page)
    cdp.send('Page.crash').catch(() => {})
    await dialog(instance.pid, 'HashPad Recovery', 'Retry')
    await browser.close().catch(() => {})
    await connect()
    await expect(page.locator('#vaultPanel')).toBeVisible()
    expect(page.url()).toBe(sealed)
    await page
      .locator('#vaultUnlockPassphrase')
      .fill('Synthetic beta passphrase')
    await page.locator('#vaultUnlock').click()
    await expect(page.locator('#editor')).toHaveValue('Second beta note')
    record('Real renderer crash recovers the sealed encrypted multi-note URL')
    await exit()
    record('Confirmed Exit terminates the host')
    await start()
    action(instance.pid, 'Show')
    await tools()
    await page.getByText('Recent / Pinned', { exact: true }).click()
    await expect(
      page.getByRole('button', { name: 'Open', exact: true })
    ).toHaveCount(1)
    page.once('dialog', (d) => d.accept())
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await expect(page.locator('#vaultPanel')).toBeVisible()
    await page
      .locator('#vaultUnlockPassphrase')
      .fill('Synthetic beta passphrase')
    await page.locator('#vaultUnlock').click()
    await expect(page.locator('#editor')).toHaveValue('Second beta note')
    record(
      'Encrypted snapshot survives process restart and restores both notes'
    )
    await exit()
    record('Restarted session exits cleanly')
  } finally {
    if (instance && action(instance.pid, 'Alive').Alive) {
      try {
        const dialogs = action(instance.pid, 'DialogInspect')
        for (const d of dialogs)
          if (d.Title === 'HashPad Recovery')
            action(instance.pid, 'DialogReply', [
              '-DialogTitle',
              d.Title,
              '-Reply',
              'Cancel'
            ])
        action(instance.pid, 'Exit')
        await dialog(instance.pid, 'Exit HashPad?', 'Yes')
      } catch (e) {
        console.error(
          'Cleanup requires owned-process attention:',
          instance.pid,
          e.message
        )
      }
    }
    if (browser) await browser.close().catch(() => {})
    await fs.writeFile(
      path.join(out, 'beta-native-results.json'),
      JSON.stringify(results, null, 2)
    )
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
