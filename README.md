# HashPad

A stateless browser scratchpad based on [Anton Medvedev’s textarea](https://github.com/antonmedv/textarea), using vanilla JavaScript and native browser APIs. No runtime packages, account, document server, analytics, or external requests are required. The original MIT [LICENSE](LICENSE) covers this fork; the repository owner supplied the HashPad visual reference.

## One Text, Four Views

Open `index.html` from disk or serve the public assets over HTTPS/localhost. Open Tools or press Ctrl/Cmd+Backslash. The four buttons at the top of the drawer select interpretations of **one shared text buffer**; switching views never replaces or reformats its contents.

- **Note:** native textarea, structured prompt/blueprint/link/spec templates, plain-text copy, built-in Crimson/Gruvbox/Paper themes, and collapsed whole-document transforms. Templates append. JSON errors preserve the text; regex escape quotes metacharacters without executing regex input.
- **Diff:** two textareas split by the exact boundary `\n---HASHPAD_DIFF---\n`. An existing standalone `===` line is also recognized without changing it. Editing the left side of an unsplit note preserves unsplit text; entering a right side adds the canonical boundary. Compare shows aligned additions/deletions/unchanged lines, including whitespace and trailing empty lines. Bounds: 100,000 characters, 500 lines, 10,000 characters per line on each side, and 250,000 allocated LCS cells.
- **Calc:** line calculations, earlier variables, parentheses, arithmetic, relative additive percentages, dollar amounts, px/rem, and decimal/binary byte conversions. `$45 * 3 + 12%` gives `$151.20`; `1440px in rem` gives `90 rem` with base 16; MB is decimal and MiB binary. An editable base writes an explicit `# rem-base: 20` source directive. Results are computed, never trusted from a URL. No exchange rates, arbitrary functions, JavaScript execution, or compound units. Floating-point rounding applies. Invalid lines report local errors. Limits: 200 lines, 1,000 characters and 256 tokens per line, nesting 32, and 10,000 evaluation operations.
- **Board:** ordinary Markdown checkboxes under `## Todo`, `## Doing`, and `## Done`, shown as checklist or Kanban. Add, tick, edit, move, delete, and native card drag/drop patch the shared Markdown immediately. Unrecognized prose and lines are preserved. Checklist ticks only change the checkbox; Kanban ticks/moves keep Done consistent. Native Move buttons support keyboard and touch. IDs exist only in memory and refer to a particular source revision. Limits: 200 tasks, 500 characters per task, 200,000 source characters. Layout is a local presentation choice.

Notes containing checkboxes or a Diff boundary offer a subtle view suggestion. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo/redo shared text changes; undo history holds at most 200 snapshots in memory. Reload/navigation clears it. Escape closes Tools and restores focus. The first `# ` line sets the unprotected title.

## Sharing and Exports

Copy Edit Link / Copy Read-Only View Link encodes the latest complete shared buffer, active view, and theme. View mode disables data mutation; Clone & Edit retains the text. View mode prevents accidental changes, not copying or creating an editable link. Clipboard failure offers a manual-copy dialog. The URL counter measures the total URL: below 2,000 green, 2,000–6,000 amber, above 6,000 crimson. These are guidance, not guaranteed sharing limits.

Save as TXT or standalone Unicode HTML; Ctrl/Cmd+S exports HTML. Exports contain literal text and no executable user HTML. Ordinary unprotected URLs are compressed, **not encrypted**. URLs can remain in browser history, clipboard tools, messages, or recipients’ records.

## HashVault

**Lock with Passphrase** in Share & Copy opens a password/confirmation dialog. Protect & Copy Link encrypts the complete current document, replaces the URL with an encrypted link, copies it, and leaves the local workspace unlocked. Every later autosave, view switch, and edit/view share remains encrypted. **Lock Now** first seals the latest text; only after success does it clear plaintext controls, results, undo history, manual-copy fields, and key references. Failure retains recoverable unlocked work. Unlock requires the passphrase again. Remove Protection is an explicit confirmed operation.

Cryptography: native SubtleCrypto PBKDF2-HMAC-SHA-256 with 600,000 iterations, a random 16-byte session salt, nonextractable AES-256-GCM key, a fresh random 12-byte IV for every seal, and 128-bit authentication tag. The entire inner document is encrypted **before** compressing the outer wrapper. The protocol authenticates version, view, mode, theme, and fixed crypto parameters. A recognized encrypted link never falls back to editable raw text on authentication/parse failure. Protected titles are generic, including while unlocked. Decrypted clipboard/export operations use explicit labels and confirmation.

Use a strong passphrase: it cannot be recovered. Encryption cannot erase previously shared plaintext URLs, browser history, downloads, screenshots, or clipboard contents. It cannot protect an unlocked page against malicious extensions, compromised scripts/devices, or weak-password guessing. JavaScript reference clearing is best effort, not guaranteed physical memory erasure. Encryption increases URL length; large links may exceed transport limits. This implementation is independently tested, not a security certification. Missing Web Crypto disables Vault with a secure-context message; other views remain usable. Disk crypto availability is browser-dependent.

## Wire Format and Compatibility

New plaintext documents use exact UTF-8 JSON `{v:2,type:"note"|"diff"|"calc"|"board",mode:"edit"|"view",theme:"crimson"|"gruvbox"|"paper",enc:false,data:string}`, raw deflate, and unpadded URL-safe Base64 in the fragment. No separate hidden drafts or calculator output caches are serialized.

Vault links use `#vault1.` followed by compressed JSON with the same metadata, `enc:true`, and `data:{salt,iv,ciphertext}`. Binary fields are unpadded base64url. AAD is UTF-8 `JSON.stringify(['HashVault',2,type,mode,theme,'PBKDF2-SHA256',600000,'AES-GCM-256',128])`. Authenticated inner metadata must match the outer wrapper.

Existing v1 textarea envelopes, compressed text/NUL/style, literal JSON notes, and raw fragment text import into Note. Imported styles pass a presentation-only CSS allowlist; resource-loading declarations are excluded. The exact v2 format persists text/theme, not legacy custom inline CSS. Nonversioned malformed compression falls back to safe raw text; recognized invalid/encrypted versioned data does not silently become a note. Encoded inputs are limited to 2,000,000 characters; ordinary documents/inner plaintext to 4 MB; encrypted outer JSON to 6 MB, all with bounded processing.

## Runtime, Offline, and Modules

The browser must support native raw-deflate CompressionStream/DecompressionStream. Classic scripts and relative paths support direct `file://` opening without a module server. Service workers require HTTPS or localhost and are skipped on disk. After a successful hosted visit, the public shell is cached for offline use under the app scope; cache cleanup preserves unrelated/nested app caches. No note, key, or passphrase is written to localStorage, sessionStorage, IndexedDB, or shell caches.

There is no runtime build step. Deploy only the public staged allowlist, not tests or development dependencies. Test tooling is dev-only. See [module APIs and consumption example](docs/modules-api.md), [design](docs/modules-design.md), `package.json`, and `tests/` for reproducible checks and their limits.

Deployment requires the owner’s configured Cloudflare account ID and scoped Pages Edit token in GitHub Secrets. The Actions helper verifies `textarea-my` with production branch `main`, creates it only after the exact project-not-found response, and fails safely on other errors without logging credentials or API response bodies.
