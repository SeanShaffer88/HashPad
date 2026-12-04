const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  root = path.resolve(__dirname, '..')
const context = { URL }
context.globalThis = context
for (const name of ['workflow.js', 'clipper.js'])
  vm.runInNewContext(
    fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n'),
    context,
    { filename: name }
  )
fs.writeFileSync(
  path.join(root, 'hashpad-clipper.user.js'),
  context.HashClipper.userscript(context.HashWorkflow.PUBLIC_URL)
)
console.log(
  'Built standalone userscript from canonical clipper implementation.'
)
