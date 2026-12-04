// Explicit owned-process integration test; diagnostic mode and synthetic data only.
const { chromium, expect } = require('@playwright/test'),
  path = require('node:path'),
  fs = require('node:fs/promises'),
  http = require('node:http'),
  { execFileSync, spawn } = require('node:child_process')
const [exeArg, pidArg, portArg, outArg] = process.argv.slice(2),
  exe = path.resolve(exeArg || ''),
  pid = Number(pidArg),
  port = Number(portArg),
  out = path.resolve(outArg || '')
if (!exeArg || !pid || !port || !outArg)
  throw Error('Provide owned executable, PID, test port and output directory.')
const adapter = path.join(__dirname, 'Window-Test-Adapter.ps1'),
  results = []
function windowAction(action, extra = []) {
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
        action,
        ...extra
      ],
      { encoding: 'utf8' }
    )
  )
}
const record = (name, detail) => {
  results.push({ name, status: 'pass', detail })
  console.log('PASS ' + name)
}
;(async () => {
  await fs.mkdir(out, { recursive: true })
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, {
      noDefaults: true
    }),
    context = browser.contexts()[0],
    page = context
      .pages()
      .find((p) => p.url().startsWith('https://hashpad.local/'))
  let sink,
    exitRequested = false
  try {
    if (!page) throw Error('No private local HashPad page.')
    expect(windowAction('Inspect').Visible).toBe(false)
    record('Starts hidden in tray')
    windowAction('Show')
    await expect.poll(() => windowAction('Inspect').Visible).toBe(true)
    await context.setOffline(true)
    const focusSession = await context.newCDPSession(page)
    await focusSession.send('Emulation.setFocusEmulationEnabled', {
      enabled: true
    })
    await expect(page.locator('#editor')).toBeVisible()
    record('Bundled application works offline over virtual HTTPS')
    expect(await page.evaluate(() => HashPadHost)).toMatchObject({
      desktop: true,
      shareBaseURL: 'https://textarea-my-b9v.pages.dev/'
    })
    record('Desktop adapter is present with public share base')
    await page.evaluate(() => {
      window.testCopies = []
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (value) => window.testCopies.push(value) }
      })
    })
    await page.locator('#editor').fill('# Native Fixture\nDesktop snow 雪 🙂')
    windowAction('Tools')
    await expect(page.locator('#drawerToggle')).toHaveAttribute(
      'aria-expanded',
      'true'
    )
    await expect(page.getByLabel('Canvas View').locator('option')).toHaveCount(
      12
    )
    await page
      .getByRole('button', { name: 'Copy As WFBP', exact: true })
      .dispatchEvent('click')
    await expect
      .poll(() => page.evaluate(() => window.testCopies.length))
      .toBe(1)
    expect(await page.evaluate(() => window.testCopies[0])).toContain(
      'Desktop snow 雪 🙂'
    )
    record('WFBP handoff works in real WebView2')
    await page.locator('#copyEditUrl').dispatchEvent('click')
    await expect
      .poll(() => page.evaluate(() => window.testCopies.length))
      .toBe(2)
    expect(await page.evaluate(() => window.testCopies[1])).toMatch(
      /^https:\/\/textarea-my-b9v.pages.dev\/#/
    )
    record('Share links use public host instead of private desktop URI')
    await page.locator('#vaultProtect').dispatchEvent('click')
    await page.locator('#vaultPassphrase').fill('Native synthetic phrase')
    await page.locator('#vaultConfirm').fill('Native synthetic phrase')
    await page.locator('#vaultSubmit').dispatchEvent('click')
    await expect(page).toHaveURL(/#vault1\./)
    await page.locator('#vaultLock').dispatchEvent('click')
    await expect(page.locator('#vaultPanel')).toBeVisible()
    await page.locator('#vaultUnlockPassphrase').fill('Native synthetic phrase')
    await page.locator('#vaultUnlock').dispatchEvent('click')
    await expect(page.locator('#editor')).toHaveValue(
      '# Native Fixture\nDesktop snow 雪 🙂'
    )
    record('Native Web Crypto encrypt, lock and unlock round trip')
    await context.setOffline(false)
    let hits = 0
    sink = http.createServer((request, response) => {
      hits++
      response.writeHead(200).end('unexpected')
    })
    await new Promise((resolve) => sink.listen(0, '127.0.0.1', resolve))
    const address =
      'http://127.0.0.1:' + sink.address().port + '/owned-boundary-test'
    const blocked = await page.evaluate(async (address) => {
      try {
        await fetch(address, { mode: 'no-cors' })
        return false
      } catch {
        return true
      }
    }, address)
    expect(blocked).toBe(true)
    expect(hits).toBe(0)
    record('Native CSP rejects requests before reaching an owned loopback sink')
    const before = page.url()
    await page.evaluate(() =>
      window.open('file:///HashPadBlockedFixture.txt', '_blank')
    )
    expect(page.url()).toBe(before)
    expect(context.pages()).toHaveLength(1)
    record('Untrusted non-HTTP popup scheme blocked')
    await page.locator('#vaultLock').dispatchEvent('click')
    await expect(page.locator('#vaultPanel')).toBeVisible()
    windowAction('Hide')
    await expect.poll(() => windowAction('Inspect').Visible).toBe(false)
    windowAction('Show')
    await expect.poll(() => windowAction('Inspect').Visible).toBe(true)
    await expect(page.locator('#vaultPanel')).toBeVisible()
    record('Close-to-tray preserves the locked session and Show restores it')
    if (windowAction('ProbeHotkey').HotkeyAvailable) {
      windowAction('ToggleHotkey')
      await expect
        .poll(() => windowAction('ProbeHotkey').HotkeyAvailable)
        .toBe(false)
      windowAction('ToggleHotkey')
      await expect
        .poll(() => windowAction('ProbeHotkey').HotkeyAvailable)
        .toBe(true)
      record(
        'Optional global shortcut registers and unregisters without persistent settings'
      )
    } else
      results.push({
        name: 'Optional global shortcut',
        status: 'not-run',
        detail: 'Shortcut already owned by another app; no takeover attempted.'
      })
    const child = spawn(exe, ['--tray'], { windowsHide: true, stdio: 'ignore' })
    const code = await new Promise((resolve) => child.once('exit', resolve))
    expect(code).toBe(0)
    expect(windowAction('Inspect').ProcessId).toBe(pid)
    record('Second launch reuses the existing window')
    if (process.env.HASHPAD_NATIVE_SCREENSHOT === '1') {
      try {
        await page.screenshot({
          path: path.join(out, 'hashpad-native-locked.png'),
          timeout: 8000
        })
      } catch {
        results.push({
          name: 'Native compositor screenshot',
          status: 'unavailable',
          detail:
            'WebView2 CDP capture did not complete; no visual certification claimed.'
        })
      }
    }
    windowAction('Exit')
    await expect
      .poll(() =>
        windowAction('DialogInspect').some((d) => d.Title === 'Exit HashPad?')
      )
      .toBe(true)
    windowAction('DialogReply', [
      '-DialogTitle',
      'Exit HashPad?',
      '-Reply',
      'Yes'
    ])
    exitRequested = true
    await expect
      .poll(() => windowAction('Alive').Alive, { timeout: 20000 })
      .toBe(false)
    record('Explicit Exit closes the native process')
  } finally {
    if (!exitRequested) {
      try {
        windowAction('Exit')
        await expect
          .poll(() =>
            windowAction('DialogInspect').some(
              (d) => d.Title === 'Exit HashPad?'
            )
          )
          .toBe(true)
        windowAction('DialogReply', [
          '-DialogTitle',
          'Exit HashPad?',
          '-Reply',
          'Yes'
        ])
      } catch {}
    }
    if (sink) await new Promise((resolve) => sink.close(resolve))
    await browser.close().catch(() => {})
    await fs.writeFile(
      path.join(out, 'native-results.json'),
      JSON.stringify(results, null, 2)
    )
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
