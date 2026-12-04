# HashPad Module APIs

All modules are original fork code under the root MIT LICENSE. They use standard browser/Node primitives, perform no network/storage operations, and do not start background work at import. Classic scripts expose one browser global; CommonJS exports enable independent consumption from the staged artifact. `modules-ui.js` is the DOM host adapter, not a standalone domain module.

| File / Global | Public API |
| --- | --- |
| scratchpad.js / Scratchpad | Templates, themes, legacy encode/decode, compression, plain-text transforms |
| workspace.js / Workspace | validateDocument, encodeDocument, decodeDocument; exact v2 shared-buffer schema |
| vault.js / HashVault | isVaultHash, parseEnvelope, createSession, seal, open, unlock |
| diff.js / HashDiff | splitDiff, replaceDiffSide, compareLines, DELIMITER |
| calc.js / HashCalc | evaluateSheet(source,{basePx}); results and earlier variable records |
| board.js / HashBoard | parseMarkdown, patchMarkdown, appendMarkdown; immutable validateBoard/addTask/updateTask/removeTask helpers |

Validation rejects unsupported types, unknown schema fields, and resource-limit violations. Rendering and clipboard/export authorization belong to the app adapter. Only the app owns revision sequencing and secret lifecycle. Domain APIs do not read the DOM. Vault uses `workspace.js` and `scratchpad.js`; Workspace's legacy import uses Scratchpad. Load classic scripts in the order declared by index.html; browser Vault additionally needs native SubtleCrypto.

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
