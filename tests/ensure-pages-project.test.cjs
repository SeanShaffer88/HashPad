const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const path = require('node:path')
const { ensurePagesProject, PROJECT_NAME, PRODUCTION_BRANCH } = require('../scripts/ensure-pages-project.cjs')
const accountId = '1234567890abcdef1234567890abcdef'
const token = 'SYNTHETIC-ONLY-NOT-A-REAL-TOKEN'
const origin = `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`
const message = 'Could not ensure Cloudflare Pages project.'
const existing = (overrides = {}, status = 200) => new Response(JSON.stringify({ success: true, result: { name: 'hashpad', production_branch: 'main', ...overrides } }), { status })
const missing = () => new Response(JSON.stringify({ success: false, errors: [{ code: 8000007, message: 'Missing synthetic project' }] }), { status: 404 })
const failure = (status, code = 10000) => new Response(JSON.stringify({ success: false, errors: [{ code, message: `Private upstream detail ${token} ${accountId}` }] }), { status })
function sequence(responses) {
  const calls = []
  return { calls, fetchImpl: async (url, options) => {
    calls.push({ url: String(url), options })
    assert.ok(responses.length, 'Unexpected additional request')
    const response = responses.shift()
    if (response instanceof Error) throw response
    return typeof response === 'function' ? response(url, options) : response
  } }
}
async function rejectsGeneric(operation) {
  await assert.rejects(operation, error => {
    assert.equal(error.message, message)
    assert.ok(!error.message.includes(token))
    assert.ok(!error.message.includes(accountId))
    return true
  })
}

test('import is inert and exposes fixed target constants', () => {
  assert.equal(PROJECT_NAME, 'hashpad')
  assert.equal(PRODUCTION_BRANCH, 'main')
  const helper = path.resolve(__dirname, '../scripts/ensure-pages-project.cjs')
  const code = `globalThis.fetch=()=>{throw new Error('Unexpected network')};require(${JSON.stringify(helper)});`
  const result = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 5000 })
  assert.equal(result.status, 0)
  assert.equal(result.stdout, '')
  assert.equal(result.stderr, '')
})

test('existing exact project needs one bounded, nonredirecting account-scoped GET', async () => {
  const mock = sequence([existing()])
  assert.equal(await ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }), 'existing')
  assert.equal(mock.calls.length, 1)
  const { url, options } = mock.calls[0]
  assert.equal(url, origin + '/hashpad')
  assert.equal(options.method || 'GET', 'GET')
  assert.equal(options.redirect, 'error')
  assert.ok(options.signal instanceof AbortSignal)
  assert.equal(new Headers(options.headers).get('authorization'), 'Bearer ' + token)
})

test('details reports only validated public HashPad hostnames without changing the default API', async () => {
  for (const subdomain of ['hashpad.pages.dev', 'hashpad-b9v.pages.dev']) {
    const mock = sequence([existing({subdomain})])
    assert.deepEqual(await ensurePagesProject({accountId,token,fetchImpl:mock.fetchImpl,details:true}),{status:'existing',url:'https://'+subdomain+'/'})
    assert.equal(mock.calls.length,1)
  }
})

test('details refuses missing, unrelated or injected hostname metadata without creating another project', async () => {
  for (const subdomain of [undefined,'other.pages.dev','hashpad.evil.example','https://hashpad.pages.dev','hashpad.pages.dev/path','hashpad.pages.dev\nsecret']) {
    const mock=sequence([existing({subdomain})])
    await rejectsGeneric(()=>ensurePagesProject({accountId,token,fetchImpl:mock.fetchImpl,details:true}))
    assert.equal(mock.calls.length,1)
  }
})

test('details preserves create and conflict-recheck safety while reporting the assigned hostname', async () => {
  for (const [responses,status] of [[ [missing(),existing({subdomain:'hashpad-test.pages.dev'},201)],'created'],[ [missing(),failure(409),existing({subdomain:'hashpad-test.pages.dev'})],'existing']]) {
    const mock=sequence(responses)
    assert.deepEqual(await ensurePagesProject({accountId,token,fetchImpl:mock.fetchImpl,details:true}),{status,url:'https://hashpad-test.pages.dev/'})
  }
})

test('only authoritative missing project creates the exact fixed name and branch', async () => {
  const mock = sequence([missing(), existing({}, 201)])
  assert.equal(await ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }), 'created')
  assert.deepEqual(mock.calls.map(call => call.options.method || 'GET'), ['GET', 'POST'])
  assert.equal(mock.calls[1].url, origin)
  assert.deepEqual(JSON.parse(mock.calls[1].options.body), { name: 'hashpad', production_branch: 'main' })
  assert.match(new Headers(mock.calls[1].options.headers).get('content-type'), /application\/json/)
  assert.equal(mock.calls[1].options.redirect, 'error')
})

for (const [label, response] of [
  ['authorization failure', () => failure(403)],
  ['authentication failure', () => failure(401)],
  ['other not-found code', () => failure(404, 10000)],
  ['project code on server failure', () => failure(500, 8000007)],
  ['rate limiting', () => failure(429)],
  ['redirect', () => new Response('', { status: 302, headers: { location: 'https://example.invalid/' } })],
  ['malformed JSON', () => new Response('not JSON', { status: 200 })],
  ['false API success', () => failure(200)],
  ['wrong project', () => existing({ name: 'another-project' })],
  ['wrong branch', () => existing({ production_branch: 'other' })],
  ['network failure', () => new Error(`Network upstream detail ${token} ${accountId}`)],
  ['timeout', () => new DOMException('Synthetic timeout detail', 'TimeoutError')],
]) {
  test(`${label} fails generically and never creates`, async () => {
    const mock = sequence([response()])
    await rejectsGeneric(() => ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }))
    assert.equal(mock.calls.length, 1)
  })
}

test('only POST HTTP 409 allows one exact-target race recheck', async () => {
  const mock = sequence([missing(), failure(409), existing()])
  assert.equal(await ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }), 'existing')
  assert.equal(mock.calls.length, 3)
  assert.equal(mock.calls[2].url, origin + '/hashpad')
  assert.equal(mock.calls[2].options.method || 'GET', 'GET')
})

test('an empty POST conflict body is accepted only after exact project verification', async () => {
  const mock = sequence([missing(), new Response(null, { status: 409 }), existing()])
  assert.equal(await ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }), 'existing')
  assert.equal(mock.calls.length, 3)
})

test('an unsuccessful conflict recheck fails without further attempts', async () => {
  const mock = sequence([missing(), failure(409), missing()])
  await rejectsGeneric(() => ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }))
  assert.equal(mock.calls.length, 3)
})

test('other creation failures never trigger a lookup fallback', async () => {
  for (const status of [400, 403, 429, 500]) {
    const mock = sequence([missing(), failure(status)])
    await rejectsGeneric(() => ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }))
    assert.equal(mock.calls.length, 2)
  }
})

test('created or raced projects with unexpected settings are refused without repair', async () => {
  for (const responses of [[missing(), existing({ production_branch: 'other' }, 201)], [missing(), failure(409), existing({ name: 'other' })]]) {
    const mock = sequence(responses)
    await rejectsGeneric(() => ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }))
    assert.ok(mock.calls.length <= 3)
    assert.ok(mock.calls.every(call => ['GET', 'POST'].includes(call.options.method || 'GET')))
  }
})

test('oversized response bodies fail with bounded generic diagnostics', async () => {
  for (const headers of [{ 'content-length': '262145' }, {}]) {
    const mock = sequence([new Response('x'.repeat(262145), { status: 200, headers })])
    await rejectsGeneric(() => ensurePagesProject({ accountId, token, fetchImpl: mock.fetchImpl }))
    assert.equal(mock.calls.length, 1)
  }
})

test('invalid account and credential inputs are rejected before any request', async () => {
  let calls = 0
  const fetchImpl = async () => { calls++; throw new Error('Unexpected network') }
  for (const badAccount of ['', 'a'.repeat(31), 'g'.repeat(32), '../another-account', 'a'.repeat(32) + '/pages']) {
    await rejectsGeneric(() => ensurePagesProject({ accountId: badAccount, token, fetchImpl }))
  }
  for (const badToken of ['', ' ', 'token\r\nInjected: header', 'token\u0000', '雪', 'a'.repeat(10001)]) {
    await rejectsGeneric(() => ensurePagesProject({ accountId, token: badToken, fetchImpl }))
  }
  assert.equal(calls, 0)
})

test('the ten-second deadline aborts both request and stalled response-body work', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const stalledBody of [false, true]) {
    let requestSignal
    const fetchImpl = async (url, { signal }) => {
      requestSignal = signal
      if (!stalledBody) return new Promise(() => {})
      return new Response(new ReadableStream({
        start(controller) { signal.addEventListener('abort', () => controller.error(new Error('Synthetic body abort')), { once: true }) },
      }), { status: 200 })
    }
    const checked = rejectsGeneric(() => ensurePagesProject({ accountId, token, fetchImpl }))
    await Promise.resolve()
    t.mock.timers.tick(9999)
    assert.equal(requestSignal.aborted, false)
    t.mock.timers.tick(1)
    await checked
    assert.equal(requestSignal.aborted, true)
  }
})
