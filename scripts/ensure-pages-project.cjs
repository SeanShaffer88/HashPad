'use strict';

const PROJECT_NAME = 'hashpad';
const PRODUCTION_BRANCH = 'main';
const MAX_RESPONSE_BYTES = 256 * 1024;
const REQUEST_TIMEOUT_MS = 10_000;
const failure = () => new Error('Could not ensure Cloudflare Pages project.');

// Importing this helper performs no I/O. Credentials are used only by an explicit call.
async function ensurePagesProject({accountId, token, fetchImpl = globalThis.fetch, details = false} = {}) {
  if (typeof accountId !== 'string' || !/^[a-f0-9]{32}$/i.test(accountId) || typeof token !== 'string' || token.length > 4096 || !/^[\x21-\x7e]+$/.test(token) || typeof fetchImpl !== 'function' || typeof details !== 'boolean') throw failure();
  const base = `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`;
  const exactProject = body => body?.success === true && body.result?.name === PROJECT_NAME && body.result?.production_branch === PRODUCTION_BRANCH;
  function finish(status, body) {
    if (!details) return status;
    const subdomain = body.result?.subdomain;
    if (typeof subdomain !== 'string' || !new RegExp('^' + PROJECT_NAME + '(?:-[a-z0-9]{1,50})?\\.pages\\.dev$').test(subdomain)) throw failure();
    return {status, url: 'https://' + subdomain + '/'};
  }

  async function request(method, path, payload) {
    const controller = new AbortController();
    let timeout;
    try {
      return await Promise.race([
        (async () => {
          const response = await fetchImpl(base + path, {
            method,
            redirect: 'error',
            signal: controller.signal,
            headers: {Authorization: `Bearer ${token}`, Accept: 'application/json', ...(payload ? {'Content-Type': 'application/json'} : {})},
            ...(payload ? {body: JSON.stringify(payload)} : {}),
          });
          if (!response || !Number.isInteger(response.status) || response.status < 200 || response.status > 599 || response.redirected) throw failure();
          const lengthHeader = response.headers.get('content-length');
          if (lengthHeader && (!/^\d+$/.test(lengthHeader) || Number(lengthHeader) > MAX_RESPONSE_BYTES)) throw failure();
          // Conflict bodies can be empty; the exact project GET is authoritative.
          if (method === 'POST' && response.status === 409) {
            await response.body?.cancel();
            return {status: 409, body: null};
          }
          const reader = response.body?.getReader();
          if (!reader) throw failure();
          const chunks = [];
          let length = 0;
          try {
            while (true) {
              const {done, value} = await reader.read();
              if (done) break;
              length += value.byteLength;
              if (length > MAX_RESPONSE_BYTES) { await reader.cancel(); throw failure(); }
              chunks.push(value);
            }
          } finally { reader.releaseLock(); }
          const bytes = new Uint8Array(length);
          let offset = 0;
          for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
          let body;
          try { body = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); } catch { throw failure(); }
          return {status: response.status, body};
        })(),
        new Promise((_, reject) => { timeout = setTimeout(() => { controller.abort(); reject(failure()); }, REQUEST_TIMEOUT_MS); }),
      ]);
    } catch { throw failure(); }
    finally { clearTimeout(timeout); controller.abort(); }
  }

  try {
    const existing = await request('GET', '/' + PROJECT_NAME);
    if (existing.status >= 200 && existing.status < 300 && exactProject(existing.body)) return finish('existing', existing.body);
    const absent = existing.status === 404 && existing.body?.success === false && Array.isArray(existing.body.errors) && existing.body.errors.length > 0 && existing.body.errors.every(error => error?.code === 8000007);
    if (!absent) throw failure();
    const created = await request('POST', '', {name: PROJECT_NAME, production_branch: PRODUCTION_BRANCH});
    if (created.status >= 200 && created.status < 300 && exactProject(created.body)) return finish('created', created.body);
    if (created.status === 409) {
      const raced = await request('GET', '/' + PROJECT_NAME);
      if (raced.status >= 200 && raced.status < 300 && exactProject(raced.body)) return finish('existing', raced.body);
    }
    throw failure();
  } catch { throw failure(); }
}

module.exports = {ensurePagesProject, PROJECT_NAME, PRODUCTION_BRANCH};

if (require.main === module) {
  ensurePagesProject({accountId: process.env.CLOUDFLARE_ACCOUNT_ID, token: process.env.CLOUDFLARE_API_TOKEN, details: true})
    .then(result => { console.log(result.status === 'created' ? 'Cloudflare Pages project created.' : 'Cloudflare Pages project verified.'); console.log('HashPad URL: ' + result.url); })
    .catch(() => { console.error('Could not ensure Cloudflare Pages project. Check the configured deployment credentials and project settings.'); process.exitCode = 1; });
}
