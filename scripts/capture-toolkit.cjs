// Reproducible screenshots of owned test pages; no personal browser profile.
const { chromium } = require('@playwright/test')
const { deflateRawSync } = require('node:zlib')
const fs = require('node:fs/promises'),
  path = require('node:path')
const server = require('../tests/server.cjs')
const output = path.resolve(process.argv[2] || 'work/toolkit-screenshots')
const fixtures = {
  note: '# A Portable Workspace\n\nOne link. Every useful view.\n\n## Goal\nKeep a spec, a budget and a checklist together.\n\n## Constraints\n- No backend or telemetry\n- Works offline\n- Plain text remains the source\n\n[HashPad] - https://github.com/SeanShaffer88/textarea',
  grid: 'Project,Hours,Status\nHashPad,24,Doing\nDocumentation,8,Todo\nTesting,12,Done\nDesign,6,Done',
  regex:
    '# regex: {"pattern":"(?<name>Hash\\\\w+)","flags":"g","replacement":"$<name>","tests":[]}\nHashPad travels in a link. HashVault keeps its secrets locked.',
  slides:
    '# Ideas That Travel\n\nA complete workspace in one portable URL.\n\n- Write a spec\n- Compare a config\n- Plan the work\n---\n# Offline By Design\n\nNo account. No backend. No telemetry.',
  diagram:
    '[Write Text] -> [Choose View] -> [Compress]\n[Compress] -> [URL Hash]: portable\n[URL Hash] -> [Share Link]\n[URL Hash] -> [QR Code]\n[URL Hash] -> [Offline HTML]',
  outline:
    '# HashPad\n## Capture\n  - Notes\n  - Links\n## Understand\n  - JSON\n  - Regex\n  - Charts\n## Share\n  - Encrypted Links\n  - QR Codes\n  - Offline Files',
  chart: 'Week,Completed\nWeek 1,8\nWeek 2,13\nWeek 3,18\nWeek 4,24',
  json: '{"project":"HashPad","offline":true,"views":["Note","Grid","Regex"],"privacy":{"telemetry":false}}'
}
;(async () => {
  await fs.mkdir(output, { recursive: true })
  const browser = await chromium.launch(),
    page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    for (const [type, data] of Object.entries(fixtures)) {
      const wire = {
          v: 2,
          type,
          mode: 'edit',
          theme: 'crimson',
          enc: false,
          data
        },
        hash = deflateRawSync(JSON.stringify(wire)).toString('base64url')
      await page.goto('http://127.0.0.1:4187/textarea/#' + hash)
      await page.waitForFunction(
        (type) => document.body.dataset.workspace === type,
        type
      )
      if (type === 'note') await page.locator('#drawerToggle').click()
      await page.screenshot({
        path: path.join(output, `hashpad-expanded-${type}-1440.png`)
      })
      if (type === 'note') {
        await page.setViewportSize({ width: 320, height: 900 })
        await page.screenshot({
          path: path.join(output, 'hashpad-expanded-note-320.png')
        })
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.keyboard.press('Control+k')
        await page.getByLabel('Find Command').fill('JSON')
        await page.screenshot({
          path: path.join(output, 'hashpad-expanded-commands-1440.png')
        })
        await page
          .getByRole('dialog', { name: 'Commands' })
          .getByRole('button', { name: 'Close', exact: true })
          .click()
        await page.locator('#drawerToggle').click()
      }
    }
    for (const theme of ['gruvbox', 'paper']) {
      await page.goto(
        'http://127.0.0.1:4187/textarea/#' +
          deflateRawSync(
            JSON.stringify({
              v: 2,
              type: 'grid',
              mode: 'view',
              theme,
              enc: false,
              data: fixtures.grid
            })
          ).toString('base64url')
      )
      await page.waitForFunction(
        (theme) => document.documentElement.dataset.theme === theme,
        theme
      )
      await page.screenshot({
        path: path.join(output, `hashpad-expanded-${theme}-1440.png`)
      })
    }
    if (errors.length) throw Error(errors.join('\n'))
    console.log(`Captured 12 screenshots in ${output}; no page errors.`)
  } finally {
    await browser.close()
    server.closeAllConnections()
    server.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
  server.close()
})
