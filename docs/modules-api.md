# HashPad Module APIs

All modules are original fork code under the root MIT LICENSE. They use standard browser/Node primitives, perform no network/storage operations, and do not start background work at import. Classic scripts expose one browser global; CommonJS exports enable independent consumption from the staged artifact. `modules-ui.js` is the DOM host adapter, not a standalone domain module.

| File / Global | Public API |
| --- | --- |
| scratchpad.js / Scratchpad | Templates, themes, legacy encode/decode, compression, plain-text transforms |
| workspace.js / Workspace | validateDocument, encodeDocument, decodeDocument, types; v2 note and v3 bundle schemas |
| vault.js / HashVault | isVaultHash, parseEnvelope, createSession, seal, open, unlock |
| diff.js / HashDiff | splitDiff, replaceDiffSide, compareLines (optional ignoreWhitespace), unifiedDiff, DELIMITER |
| calc.js / HashCalc | evaluateSheet(source,{basePx}); results and earlier variable records |
| board.js / HashBoard | parseMarkdown, patchMarkdown, appendMarkdown; immutable validateBoard/addTask/updateTask/removeTask helpers |
| toolkit.js / HashTools | csv, writeCSV, markdownTable, json, sortKeys, pointer, recipe, transforms, encodings, config, unicode, time, token, textStats, sha256 |

Validation rejects unsupported types, unknown schema fields, and resource-limit violations. Rendering and clipboard/export authorization belong to the app adapter. Only the app owns revision sequencing and secret lifecycle. Domain APIs do not read the DOM. Vault uses `workspace.js` and `scratchpad.js`; Workspace's legacy import uses Scratchpad. Load classic scripts in the order declared by index.html; browser Vault additionally needs native SubtleCrypto.

`toolkit-ui.js` consumes HashTools and renders derived views with DOM text nodes.
`extras.js` owns browser adapters (BroadcastChannel, camera, palette and
downloads). `snapshots.js` owns IndexedDB snapshot storage. `viewer.js` owns the
read-only viewer and the safe style rules. `autolock.js` owns the HashVault
auto-lock timer. It holds no key and no text. Neither adapter starts work until its explicit `create(host)` call.
Vault continues to encrypt the complete validated wire document, including v3
bundles. QR vendor scripts are separately licensed; see `vendor/README.md`.

Consume the pure tools from the staged artifact without starting the application:

```js
const tools = require('/absolute/path/to/staged-site/toolkit.js')
const rows = tools.csv('Name,Value\nA,2\nB,4')
console.log(tools.markdownTable(rows))
console.log(tools.recipe(' b \na\na', ['Trim Lines', 'Dedupe Lines', 'Sort A–Z']))
```

Public API limits are checked at operation boundaries. Regex execution belongs
to ToolkitUI's disposable worker, not HashTools; no transform evaluates scripts.

A minimal independent Node consumer from the extracted static archive (Node with native Web Crypto and raw deflate):

```js
const Workspace = require('./workspace.js');
const Vault = require('./vault.js');
const Diff = require('./diff.js');
const Calc = require('./calc.js');
const Board = require('./board.js');
(async () => {
const document = Workspace.validateDocument({
  v: 2, type: 'note', mode: 'edit', theme: 'crimson', enc: false, data: 'Hello 👋'
});
const session = await Vault.createSession('example-only-passphrase');
const hash = await Vault.seal(document, session);
const restored = await Vault.open(await Vault.parseEnvelope(hash), session);
console.log(restored.data);
console.log(Diff.compareLines('before', 'after'));
console.log(Calc.evaluateSheet('$45 * 3 + 12%', {basePx: 16}).results);
const source = 'Notes stay here.\n\n## Todo\n- [ ] Ship';
const parsed = Board.parseMarkdown(source);
console.log(Board.patchMarkdown(source, parsed.tasks[0].id, {checked: true}));
})().catch(console.error);
```

Never use its example passphrase for real data. Tests consume the packed artifacts separately; passed commands and browser/security limits are recorded by the project verification report rather than inferred from this example.
# Workflow And Capture APIs

`HashWorkflow.toWfbp({type,data}, options)` returns Markdown for one active note.
Options are `title`, `goal`, `context`, `constraints`, `output`, and `verification`.
It rejects oversized source/sections and uses a fence longer than source fences.
`HashWorkflow.shareBase(url)` accepts credential-free HTTP(S), removing the fragment.

`HashClipper.bookmarklet('text'|'links', destination)` and
`HashClipper.userscript(destination)` return self-contained capture scripts.
`HashClipper.capture(kind, destination, privilegedOpen?)` runs only when explicitly
called in a page. Without `privilegedOpen`, it reserves a new tab before compression.
All functions are inert on import. Browser script globals and CommonJS exports
share the canonical implementation.

Example: `HashWorkflow.toWfbp({type:'note', data:'# Goal\nBuild a parser'})`.
The UI host supplies state, Vault consent and clipboard adapters; modules own no
document persistence. `public-assets.json` is the public-site/package allowlist.
