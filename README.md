# HashPad

Make notes, diffs, and small workspaces you can share in a link. Runs in your browser or from the Windows tray.

**On this page:** [Start here](#start-here) · [Screenshots](#screenshots) · [Guide](#help-and-reference)

## Start here

The Windows download is a beta. Share links only with people you trust. See below for how to use encryption for private workspaces.

[Open HashPad in your browser](https://hashpad-c9l.pages.dev/) · [Download the current Windows beta ZIP](https://github.com/SeanShaffer88/HashPad/releases/download/v0.1.0-beta.1/HashPad-Desktop-0.1.0-beta.1-repack1-win-x64.zip)

## Windows Download And SmartScreen

The Windows build is unsigned. No code-signing certificate exists for this project. Windows SmartScreen can warn on the first run. The warning is expected for an unsigned beta.

Use these steps:

1. Download the ZIP from the [Releases page](https://github.com/SeanShaffer88/HashPad/releases) only.
2. Check the file hash. The [checksums and provenance](desktop/downloads/README.md) page gives the exact hash. Run `Get-FileHash` in PowerShell and compare the values.
3. Extract the full ZIP into a writable folder.
4. Open `HashPadDesktop.exe`.
5. If SmartScreen shows a warning, click **More info**.
6. Check the file name. Click **Run anyway** only when the name and the hash match this page.
7. Never turn SmartScreen off. The steps above apply to this one file only.

Binary downloads live on the Releases page only. The repository tree keeps checksums and provenance records only.

## Quick Start

Download or clone this repository and open `index.html` in a modern browser. Keep the accompanying files together. No package install or build is required to use the app.

For hosted/PWA use, serve the public files over HTTPS or localhost. A successful visit caches the app for offline use. Download Standalone HTML creates one portable file containing the app and your current workspace; protected files still require the passphrase.

| Shortcut | Action |
| --- | --- |
| Ctrl/Cmd+K | Search Commands |
| Ctrl/Cmd+Backslash | Toggle Tools |
| Ctrl/Cmd+Z / Shift+Z | Undo / Redo |
| Left / Right | Previous / Next Slide |
| Ctrl/Cmd+S | Export Read-Only HTML |

The browser must support native raw-deflate streams. Clipboard, camera, browser storage and Web Crypto availability depend on the browser and security context; see the limits below. Two QR scripts are bundled locally: Nayuki's MIT encoder and jsQR's Apache-2.0 decoder. Their [licenses and provenance](vendor/README.md) ship with the app and standalone exports.

## Browser Support

HashPad needs a current browser. The app checks no version number. It uses the features below. A browser without a required feature cannot open share links.

| Browser | Support | Notes |
| --- | --- | --- |
| Chrome and Edge | Current and previous version | Full support. These browsers ship each required feature. |
| Firefox | Current and previous version | Full support. These browsers ship each required feature. |
| Safari | Current and previous version | Full support on current systems. Old Safari versions lack raw-deflate streams. Share links fail in those versions. |
| Other Chromium browsers | Current version | The app should work. The project does not test each one. |

Required features:

- `CompressionStream` and `DecompressionStream` with the `deflate-raw` format. Share links and HashVault need these streams.
- Web Crypto (`crypto.subtle`). HashVault needs it. A secure context is required: HTTPS, localhost, `file://`, or the Windows tray build.
- IndexedDB. Local snapshots need it. The app works without it. Snapshots then stay off.
- Service workers. Offline caching on hosted pages needs one. Service workers need HTTPS or localhost. The app works without one. It then loads from disk or network on each visit.
- Clipboard, camera, and storage access vary by browser and context. A denied permission keeps the source text safe. The app shows a manual path where one exists.

## Screenshots

![HashPad workspace](docs/images/hashpad-workspace.png)

Browser workspace. The Windows beta has a separate download.

![Note view with the Tools panel open](docs/images/hashpad-note-tools.png)

Note view with the Tools panel open. The Share & Copy stack shows the Auto-Lock setting.

![Note view with the Tools panel closed](docs/images/hashpad-note.png)

Note view with the Tools panel closed.

![Diff view](docs/images/hashpad-diff.png)

Diff view. Two texts sit side by side.

![Calc view](docs/images/hashpad-calc.png)

Calc view. Each line gives one result.

![Board view](docs/images/hashpad-board.png)

Board view. Tasks come from plain Markdown checkboxes.

## Help and reference

<details>
<summary>Usage and troubleshooting</summary>

**An offline workspace that travels in a URL.**

Write a prompt, compare configs, calculate a budget, organize tasks or inspect data—then share the complete workspace as one compressed link. HashPad runs entirely in your browser, with no account, backend, analytics, external fonts or runtime CDN.

Built with vanilla JavaScript and native browser APIs, based on [Anton Medvedev’s textarea](https://github.com/antonmedv/textarea). The repository and app are named **HashPad**.

[Toolkit Guide](docs/toolkit-guide.md) · [Module APIs](docs/modules-api.md) · [Design Contract](docs/expanded-toolkit.md) · [MIT License](LICENSE)

**Windows beta:** [HashPad 0.1.0-beta.1 Repack 1 ZIP](https://github.com/SeanShaffer88/HashPad/releases/download/v0.1.0-beta.1/HashPad-Desktop-0.1.0-beta.1-repack1-win-x64.zip) · [Checksums and provenance](desktop/downloads/README.md) · [Original beta release notes](docs/releases/0.1.0-beta.1.md). Unsigned Windows x64; installed WebView2 Runtime required. Repack 1 updates bundled web assets and links; the native executable is unchanged.

**Live app:** [hashpad-c9l.pages.dev](https://hashpad-c9l.pages.dev/). The previous
`textarea-my-b9v.pages.dev` deployment remains available for existing links and
browser-local snapshots. Storage is origin-scoped: snapshots and favorites do not
automatically transfer to the new address. Use a share link or standalone export
to carry document content between them.

![HashPad's Crimson workspace with the collapsible tools drawer and command search](docs/images/hashpad-workspace.png)

## Get The Source

```sh
git clone https://github.com/SeanShaffer88/HashPad.git
cd HashPad
```

Existing checkouts can update their remote with
`git remote set-url origin https://github.com/SeanShaffer88/HashPad.git`.
GitHub redirects the former repository address. Published beta archives retain
their original bytes and checksums; embedded historical links use that redirect.
The live app remains at https://hashpad-c9l.pages.dev/.

## What You Can Do

| Workflow | Canvas Views |
| --- | --- |
| Write And Organize | Note, Markdown, Outline / Mindmap, Checklist / Kanban Board |
| Compare And Calculate | Side-by-Side Diff, ScratchMath / Calc |
| Inspect Data | CSV / TSV Grid, JSON Workbench, Regex Lab |
| Present And Explain | Slides, SVG Flowcharts, Bar / Line Charts |

- **Carry Several Notes:** named tabs bundle specs, checklists and calculations into one URL.
- **Protect Private Work:** HashVault encrypts the complete workspace with a passphrase using native AES-GCM.
- **Share Your Way:** edit/view links, QR generation/scanning, clean text and self-contained offline HTML files.
- **Work Faster:** Ctrl/Cmd+K commands, favorites, blueprint templates, previewable transform recipes and encoding/config/URL/Unicode/date/hash/token tools.
- **Recover Locally:** explicitly saved Recent/Pinned snapshots, URL-size guidance and cross-tab comparison without automatic overwrite.
- **Keep The Canvas Clear:** full-viewport content, a collapsible right-hand drawer, and Crimson, Gruvbox or Paper themes.

Plain links are compressed, **not encrypted**. Use HashVault before sharing sensitive content. Read-only mode and expiry hints are presentation aids; they do not restrict access or revoke links.

## Text Views And Portable Workspaces

Open `index.html` from disk or serve the public assets over HTTPS/localhost. Open Tools or press Ctrl/Cmd+Backslash. Choose from twelve views of the active note's **one shared text buffer**; switching views preserves source. Add named notes to bundle a spec, checklist and budget in one URL (32 notes maximum). Share links include all bundled notes. Ctrl/Cmd+K searches commands; stars store favorite command names locally. See the [expanded toolkit guide](docs/toolkit-guide.md) for new canvases, text tools, QR, snapshots and standalone exports.

- **Note:** native textarea, structured prompt/blueprint/link/spec templates, plain-text copy, built-in Crimson/Gruvbox/Paper themes, and collapsed whole-document transforms. Templates append. JSON errors preserve the text; regex escape quotes metacharacters without executing regex input.
- **Diff:** two textareas split by the exact boundary `\n---HASHPAD_DIFF---\n`. An existing standalone `===` line is also recognized without changing it. Editing the left side of an unsplit note preserves unsplit text; entering a right side adds the canonical boundary. Compare shows aligned additions/deletions/unchanged lines, including whitespace and trailing empty lines. Bounds: 100,000 characters, 500 lines, 10,000 characters per line on each side, and 250,000 allocated LCS cells.
- **Calc:** line calculations, earlier variables, parentheses, arithmetic, relative additive percentages, dollar amounts, px/rem, and decimal/binary byte conversions. `$45 * 3 + 12%` gives `$151.20`; `1440px in rem` gives `90 rem` with base 16; MB is decimal and MiB binary. An editable base writes an explicit `# rem-base: 20` source directive. Results are computed, never trusted from a URL. No exchange rates, arbitrary functions, JavaScript execution, or compound units. Floating-point rounding applies. Invalid lines report local errors. Limits: 200 lines, 1,000 characters and 256 tokens per line, nesting 32, and 10,000 evaluation operations.
- **Board:** ordinary Markdown checkboxes under `## Todo`, `## Doing`, and `## Done`, shown as checklist or Kanban. Add, tick, edit, move, delete, and native card drag/drop patch the shared Markdown immediately. Unrecognized prose and lines are preserved. Checklist ticks only change the checkbox; Kanban ticks/moves keep Done consistent. Native Move buttons support keyboard and touch. IDs exist only in memory and refer to a particular source revision. Limits: 200 tasks, 500 characters per task, 200,000 source characters. Layout is a local presentation choice.

Notes containing checkboxes or a Diff boundary offer a subtle view suggestion. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo/redo shared text changes; undo history holds at most 200 snapshots in memory. Reload/navigation clears it. Escape closes Tools and restores focus. The first `# ` line sets the unprotected title.

## Sharing and Exports

Copy Edit Link / Copy Read-Only View Link encodes the latest complete shared buffer, active view, and theme. View mode disables data mutation; Clone & Edit retains the text. View mode prevents accidental changes, not copying or creating an editable link. Clipboard failure offers a manual-copy dialog. The URL counter measures the total URL: below 2,000 green, 2,000–6,000 amber, above 6,000 crimson. These are guidance, not guaranteed sharing limits.

Save as TXT or read-only Unicode HTML; Ctrl/Cmd+S exports that read-only HTML. Download Standalone HTML embeds the complete interactive app and workspace, preserving encryption. User HTML is never executed. Ordinary unprotected URLs are compressed, **not encrypted**. URLs can remain in browser history, clipboard tools, messages, or recipients’ records.

## HashVault

**Lock with Passphrase** in Share & Copy opens a password/confirmation dialog. Protect & Copy Link encrypts the complete current document, replaces the URL with an encrypted link, copies it, and leaves the local workspace unlocked. Every later autosave, view switch, and edit/view share remains encrypted. **Lock Now** first seals the latest text; only after success does it clear plaintext controls, results, undo history, manual-copy fields, and key references. Failure retains recoverable unlocked work. Unlock requires the passphrase again. Remove Protection is an explicit confirmed operation.

**Auto-Lock** in Share & Copy sets an idle time: 1, 5, 15, or 30 minutes. The default is off. Activity resets the timer. At the idle time, the app first seals the latest text, then locks. A failed seal keeps the workspace open and keeps the work. The choice is saved on this computer. No key or passphrase is saved.

Cryptography: native SubtleCrypto PBKDF2-HMAC-SHA-256 with 600,000 iterations, a random 16-byte session salt, nonextractable AES-256-GCM key, a fresh random 12-byte IV for every seal, and 128-bit authentication tag. The entire inner document is encrypted **before** compressing the outer wrapper. The protocol authenticates version, view, mode, theme, and fixed crypto parameters. A recognized encrypted link never falls back to editable raw text on authentication/parse failure. Protected titles are generic, including while unlocked. Decrypted clipboard/export operations use explicit labels and confirmation.

Use a strong passphrase: it cannot be recovered. Encryption cannot erase previously shared plaintext URLs, browser history, downloads, screenshots, or clipboard contents. It cannot protect an unlocked page against malicious extensions, compromised scripts/devices, or weak-password guessing. JavaScript reference clearing is best effort, not guaranteed physical memory erasure. Encryption increases URL length; large links may exceed transport limits. Automated tests cover the implementation; this is not a security certification. Missing Web Crypto disables Vault with a secure-context message; other views remain usable. Disk crypto availability is browser-dependent.

## Runtime, Offline, and Modules

The browser must support native raw-deflate CompressionStream/DecompressionStream. Classic scripts and relative paths support direct `file://` opening without a module server. Service workers require HTTPS or localhost and are skipped on disk and in standalone exports. Hosted visits cache the public shell offline; cleanup preserves unrelated/nested app caches. Only explicitly saved snapshots persist documents in IndexedDB. Command favorites store command names in localStorage. Keys and passphrases are never persisted. Storage and camera availability vary by browser/context; failures preserve source.

The page sets a strict Content Security Policy. Scripts and styles load from the app files only. Workers can start from the app files or from a local `blob:` worker. The regex tool builds that worker from a local string. The page allows no network connections, no frames, and no objects. A standalone export is one single file. Its embedded copy must run its own inline scripts and styles. That is the one documented exception. The export still allows no network connections. See [SECURITY.md](SECURITY.md).

There is no runtime build step. After source edits, run `node scripts/build-clippers.cjs`, `node scripts/build-standalone.cjs`, then `node tests/stage-site.cjs`; `npm test` runs these automatically. Deploy only the public staged allowlist in `public-assets.json`. Test tooling is dev-only. See [module APIs](docs/modules-api.md), [expansion contract](docs/expanded-toolkit.md), `package.json`, and `tests/` for checks and limits.

## Workflow, Browser Capture, And Desktop

Tools → **Workflow & Capture** offers **Copy As WFBP** and **Agent Handoff**. These wrap only the active note in Goal, Context, Constraints, Output Format, Verification, and safely fenced Source Material. Review and copy the blueprint into your coding agent. Nothing is sent to an AI service automatically. Protected copies retain Vault's plaintext confirmation.

**Browser Clipper** provides two draggable bookmarklets and an installable [userscript](https://hashpad-c9l.pages.dev/hashpad-clipper.user.js) for Violentmonkey/Tampermonkey. Select page text or links, then invoke the bookmark or userscript menu. It captures selected visible text or HTTP(S) links, includes a source URL without query/fragment, compresses locally, and opens HashPad. No form values, cookies, storage or background uploads. Clips are plaintext until protected. Sites may block bookmarklets through CSP; the userscript is an alternative. See the [capture guide](docs/workflow-guide.md).

The optional [Windows x64 tray companion](desktop/README.md) hosts the complete bundled app offline. [Download the portable Windows beta](https://github.com/SeanShaffer88/HashPad/releases/download/v0.1.0-beta.1/HashPad-Desktop-0.1.0-beta.1-repack1-win-x64.zip), extract it into a writable folder, then open `HashPadDesktop.exe`. Close hides; Exit warns before discarding work; Ctrl+Alt+H is optional and temporary. Renderer recovery restores the last sealed URL. Public share links work outside the native host. Version 0.1.0-beta.1 is unsigned and requires an installed Microsoft Edge WebView2 Runtime. Read the [beta qualification results and limits](docs/desktop-beta-verification.md). App-owned state stays beside the executable; Microsoft runtime diagnostics remain governed by Windows policy. The web app needs no WebView2 installation.

Deployment requires the owner’s configured Cloudflare account ID and scoped Pages Edit token in GitHub Secrets. The Actions helper verifies `hashpad` with production branch `main`, creates it only after the exact project-not-found response, and fails safely on other errors without logging credentials or API response bodies.

</details>

<details>
<summary>Build, tests and automation</summary>

## Wire Format and Compatibility

Single-note documents use UTF-8 JSON `{v:2,type,mode:"edit"|"view",theme:"crimson"|"gruvbox"|"paper",enc:false,data:string}`, raw deflate, and unpadded URL-safe Base64. `type` is one of the twelve views in the toolkit guide. Bundles use `{v:3,type:"workspace",mode,theme,enc:false,data:{id,active,notes:[{id,title,type,data}]}}`; `active` is a zero-based index. No derived results are serialized. Current HashPad reads older v1/v2 links; older versions cannot read new types or bundles.

Vault links use `#vault1.` followed by compressed JSON with the same metadata, `enc:true`, and `data:{salt,iv,ciphertext}`. Binary fields are unpadded base64url. AAD is UTF-8 `JSON.stringify(['HashVault',v,type,mode,theme,'PBKDF2-SHA256',600000,'AES-GCM-256',128])`. Version 2 retains original AAD; version 3 encrypts the complete bundle. Authenticated inner metadata must match the outer wrapper.

Existing v1 textarea envelopes, compressed text/NUL/style, literal JSON notes, and raw fragment text import into Note. Imported styles pass a presentation-only CSS allowlist; resource-loading declarations are excluded. The exact v2 format persists text/theme, not legacy custom inline CSS. Nonversioned malformed compression falls back to safe raw text; recognized invalid/encrypted versioned data does not silently become a note. Encoded inputs are limited to 2,000,000 characters; ordinary documents/inner plaintext to 4 MB; encrypted outer JSON to 6 MB, all with bounded processing.

</details>
