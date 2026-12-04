// Faults are injected only into new, disposable copies of a supplied package.
const { chromium, expect } = require('@playwright/test'),
  path = require('node:path'),
  fs = require('node:fs/promises'),
  { spawn, execFileSync } = require('node:child_process')
const [sourceArg, destinationArg] = process.argv.slice(2)
if (!sourceArg || !destinationArg)
  throw Error('Supply an isolated source package and a new test directory.')
const source = path.resolve(sourceArg),
  destination = path.resolve(destinationArg),
  adapter = path.join(__dirname, 'Window-Test-Adapter.ps1'),
  results = []
function action(process, verb, extra = []) {
  return JSON.parse(
    execFileSync(
      'pwsh.exe',
      [
        '-NoProfile',
        '-File',
        adapter,
        '-ProcessId',
        String(process.pid),
        '-ExpectedExecutable',
        process.exe,
        '-Action',
        verb,
        ...extra
      ],
      { encoding: 'utf8' }
    )
  )
}
async function copy(name) {
  const target = path.join(destination, name)
  await fs.cp(source, target, {
    recursive: true,
    errorOnExist: true,
    force: false,
    filter: (entry) =>
      path.relative(source, entry).split(path.sep)[0] !== 'Data'
  })
  return target
}
function launch(root, port, env = {}) {
  const exe = path.join(root, 'HashPadDesktop.exe'),
    child = spawn(exe, ['--tray', '--test-port', String(port)], {
      windowsHide: true,
      stdio: 'ignore',
      env: { ...process.env, ...env }
    })
  return {
    pid: child.pid,
    exe,
    child,
    exit: new Promise((resolve) => child.once('exit', resolve))
  }
}
const record = (name) => {
  results.push({ name, status: 'pass' })
  console.log('PASS ' + name)
}
async function fault(name, mutate, expected, env = {}) {
  const root = await copy(name)
  await mutate(root)
  const process = launch(root, 48227, env)
  await expect
    .poll(
      () =>
        action(process, 'DialogInspect').some(
          (d) => d.Title === 'HashPad Desktop'
        ),
      { timeout: 15000 }
    )
    .toBe(true)
  action(process, 'DialogReply', [
    '-DialogTitle',
    'HashPad Desktop',
    '-Reply',
    'OK'
  ])
  expect(await process.exit).toBe(expected)
  record(name)
}
;(async () => {
  await fs.mkdir(destination, { recursive: false })
  try {
    await fault(
      'Missing Required Script',
      (root) =>
        fs.rename(
          path.join(root, 'app', 'workflow.js'),
          path.join(root, 'app', 'workflow.js.missing')
        ),
      2
    )
    await fault(
      'Missing App Folder',
      (root) =>
        fs.rename(path.join(root, 'app'), path.join(root, 'app.missing')),
      2
    )
    await fault(
      'Data Path Is A File',
      (root) => fs.writeFile(path.join(root, 'Data'), 'owned fixture'),
      3
    )
    const junctionTarget = path.join(destination, 'Owned Junction Target')
    await fs.mkdir(junctionTarget)
    await fault(
      'Profile Junction Rejected',
      (root) => fs.symlink(junctionTarget, path.join(root, 'Data'), 'junction'),
      3
    )
    expect(await fs.readdir(junctionTarget)).toEqual([])
    record('Rejected junction leaves target untouched')
    const emptyRuntime = path.join(destination, 'Owned Empty Runtime')
    await fs.mkdir(emptyRuntime)
    await fault('Unavailable Runtime Folder', async () => {}, 3, {
      WEBVIEW2_BROWSER_EXECUTABLE_FOLDER: emptyRuntime
    })
    const a = launch(await copy('Portable Café 雪 🦋'), 48223),
      b = launch(await copy('Independent Copy'), 48225)
    let first, second
    try {
      for (const port of [48223, 48225])
        await expect
          .poll(
            async () => {
              try {
                return (
                  await fetch('http://127.0.0.1:' + port + '/json/version')
                ).ok
              } catch {
                return false
              }
            },
            { timeout: 20000 }
          )
          .toBe(true)
      first = await chromium.connectOverCDP('http://127.0.0.1:48223')
      second = await chromium.connectOverCDP('http://127.0.0.1:48225')
      const pa = first.contexts()[0].pages()[0],
        pb = second.contexts()[0].pages()[0]
      await expect(pa.locator('#editor')).toBeAttached()
      await expect(pb.locator('#editor')).toBeAttached()
      await pa.evaluate(() =>
        localStorage.setItem('beta-isolation', 'owned-copy-a')
      )
      expect(
        await pb.evaluate(() => localStorage.getItem('beta-isolation'))
      ).toBe(null)
      record(
        'Unicode/spaced portable paths work and simultaneous copies isolate storage'
      )
      action(a, 'Exit')
      action(b, 'Exit')
      expect(await a.exit).toBe(0)
      expect(await b.exit).toBe(0)
      record('Empty sessions exit without unnecessary discard prompts')
    } finally {
      if (first) await first.close().catch(() => {})
      if (second) await second.close().catch(() => {})
      for (const p of [a, b])
        if (action(p, 'Alive').Alive) {
          action(p, 'Exit')
          await p.exit
        }
    }
  } finally {
    await fs.writeFile(
      path.join(destination, 'failure-results.json'),
      JSON.stringify(results, null, 2)
    )
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
