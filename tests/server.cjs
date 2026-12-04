const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ico': 'image/x-icon' }
const server = http.createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    if (!pathname.startsWith('/textarea/')) { response.writeHead(404).end(); return }
    const relative = pathname.slice('/textarea/'.length) || 'index.html'
    const file = path.resolve(root, relative)
    if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return }
    const body = await fs.readFile(file)
    response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body)
  } catch { response.writeHead(404).end() }
}).listen(4173, '127.0.0.1')
module.exports = server
