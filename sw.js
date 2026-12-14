// Cache only this app's public shell. Document text remains in the URL fragment.
const CACHE_PREFIX = 'hashpad-' + self.registration.scope + '|'
const CACHE_NAME = CACHE_PREFIX + '2026-12-13-hardening-batch'
const ASSETS = ['./', './index.html', './scratchpad.css', './modules.css', './scratchpad.js', './board.js', './diff.js', './calc.js', './workspace.js', './vault.js', './autolock.js', './modules-ui.js', './viewer.js', './app.js', './workflow.js', './clipper.js', './workflow-ui.js', './hashpad-clipper.user.js', './toolkit.js', './toolkit-ui.js', './snapshots.js', './extras.js', './toolkit.css', './standalone-shell.js', './vendor/qrcodegen.js', './vendor/jsQR.js', './vendor/jsQR-LICENSE.txt', './manifest.json', './favicon.ico', './icon.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map(name => caches.delete(name)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  const allowed = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href))
  if (event.request.method !== 'GET' || !allowed.has(url.origin + url.pathname)) return
  event.respondWith(caches.open(CACHE_NAME).then(async cache => {
    const key = url.origin + url.pathname
    return await cache.match(key) || fetch(event.request)
  }))
})
