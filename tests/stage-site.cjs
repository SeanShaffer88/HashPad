// Copy only the dependency-free public site. Never upload repository/test files.
const fs = require('node:fs/promises')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const destination = path.resolve(root, 'dist')
const assets = ['index.html', 'scratchpad.js', 'workspace.js', 'vault.js', 'diff.js', 'calc.js', 'board.js', 'modules-ui.js', 'app.js', 'scratchpad.css', 'modules.css', 'sw.js', 'manifest.json', 'favicon.ico', 'icon.png', '404.html', 'LICENSE']
async function stage() {
  if (destination !== path.join(root, 'dist')) throw new Error('Unexpected staging directory')
  const existing = await fs.lstat(destination).catch(error => { if (error.code === 'ENOENT') return null; throw error })
  if (existing && (!existing.isDirectory() || existing.isSymbolicLink())) throw new Error('Staging destination must be a regular directory')
  await fs.mkdir(destination, { recursive: true })
  if ((await fs.readdir(destination)).some(name => !assets.includes(name))) throw new Error('Unexpected staging files; refusing to overwrite this directory')
  for (const entry of await fs.readdir(destination)) {
    const stat = await fs.lstat(path.join(destination, entry))
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Staging entries must be regular generated files')
  }
  for (const asset of assets) await fs.copyFile(path.join(root, asset), path.join(destination, asset))
  console.log(`Staged ${assets.length} public assets in ${destination}`)
}
stage().catch(error => { console.error(error.message); process.exitCode = 1 })
