# HashPad

A minimalist, stateless scratchpad based on [antonmedv/textarea](https://github.com/antonmedv/textarea). Your document is compressed into the URL fragment. No account, cloud note, runtime dependency, analytics, or document upload is required.

## Use

Open `index.html` directly from disk or serve this directory over HTTP. The browser must support `CompressionStream` and `DecompressionStream` with `deflate-raw`. Open **Tools** or press Ctrl/Cmd+Backslash. Escape closes the drawer and restores focus to its button.

- **Templates:** append an AI Prompt Blueprint, Bookmark / Link Bundle, Bug / Audit Spec, Project Blueprint, or Snippet / Regex / JSON without replacing existing notes.
- **Copy Clean Text / Copy Clean Prompt:** copy plain text with surrounding whitespace removed. Code indentation inside the document is preserved.
- **Links:** use `[Title] - https://example.com` or paste bare HTTP(S) URLs and choose **Format Links**. Read-only view makes HTTP(S) URLs clickable; HTML remains literal text.
- **Themes:** Crimson, Gruvbox, and Paper are stored with the document in its URL.
- **Share:** Copy Edit Link or Copy Read-Only View Link includes the latest editor text, even before the autosave delay expires. Clipboard failures offer a manual-copy dialog.
- **View mode:** hides the native textarea, presents a safe read-only viewer, and disables text transforms/templates. **Clone & Edit** creates an editable history entry; Back returns to view mode. Read-only mode prevents accidental changes; anyone with the URL can create an editable copy.
- **Quick Transforms:** collapsed by default. Trim, deterministic line sort, dedupe, link formatting, JSON formatting/minification, JSON string escape/unescape, and regex escape apply to the whole document. JSON Unescape requires a quoted JSON string. Invalid JSON leaves text unchanged. Regex Escape quotes metacharacters; it does not execute a regular expression.
- **Undo:** button or Ctrl/Cmd+Z restores edits and transforms, including Clear Pad. Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y redoes. History holds the latest 200 text snapshots in memory and resets when another URL loads.
- **Export:** Save as TXT or standalone HTML; Ctrl/Cmd+S exports HTML. HTML export contains safe literal text and theme styling without scripts or external assets.

A first line starting with `# ` sets the page title. The drawer shows the total URL character count: below 2,000 green, 2,000–6,000 amber, above 6,000 crimson. These are sharing guidance, not guaranteed browser/service limits. The viewer and drawer remain usable on narrow screens.

## URL Format and Compatibility

New links store UTF-8 JSON `{v:1,mode:"edit"|"view",theme:"crimson"|"gruvbox"|"paper",text:string}` compressed with raw deflate and unpadded URL-safe Base64. Imported legacy inline styles use an optional `style` extension. Existing compressed `text` and `text\0style` textarea links still load. The transitional third-NUL metadata format is also accepted. Only recognized versioned JSON envelopes are interpreted; ordinary JSON notes remain literal text. If decompression fails, the raw hash is safely decoded as text in edit mode, including malformed URI escapes.

Decoded documents are limited to 4 MB; encoded hashes to 2,000,000 characters. Asynchronous saves and loads use revision checks so stale compression cannot replace newer text or navigation. The whole document must fit in a URL supported by the browser and the sharing destination. URL fragments are not sent in HTTP requests, but browser history, clipboard recipients, extensions, and anyone receiving the link can read the note. Compression is not encryption.

Legacy CSS is restricted to presentation properties such as font, color, padding, and line spacing. Resource-loading CSS, custom properties, and unsupported declarations are excluded from rendering and exports. This preserves common font/color styles while preventing imported styles from making external requests. Textarea inline styling modified through DevTools is not observed; use the built-in theme presets.

## Offline and Hosting

All runtime assets use relative paths and classic scripts so direct `file://` use needs no module server. Service-worker installation requires HTTPS or localhost; it is intentionally skipped on disk. Once a hosted copy loads successfully, its shell is cached for offline use under the current app scope. Updates replace this app's own versioned cache without deleting unrelated caches. No document text is stored in Cache Storage.

The runtime has no build step. Deploy only the public asset allowlist, not development dependencies or tests. Existing deployment uses a staged static directory. Development tools are test-only and are not shipped to the browser.

## Development and Verification

`npm ci` installs test-only dependencies. `npm test` runs the declared checks; see `package.json` and `tests/` for exact scripts. Browser tests use an isolated Playwright browser profile. Run the CI workflow for reproducible validation. Browser automation does not establish full screen-reader accessibility or support in every browser.

## Provenance and License

Original textarea by Anton Medvedev, MIT. This fork retains the original [LICENSE](LICENSE). The HashPad visual reference was supplied by the repository owner. New code uses standard browser APIs; no third-party runtime source is bundled.
