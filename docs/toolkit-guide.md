# Expanded Toolkit

All controls remain inside Tools or Ctrl/Cmd+K. The canvas stays full bleed.
Views interpret text; they do not maintain competing hidden documents.

## Canvases

| View | Source And Capabilities |
| --- | --- |
| Grid | CSV/TSV/semicolon-delimited text or Markdown pipe tables. Quoted cells, doubled quotes, CRLF and embedded newlines; editable cells, sorting, filtering, sums/averages and row addition. Edits normalize to CSV. Maximum 5,000 rows / 200 columns; display is capped at 500 filtered rows and 5,000 cells. |
| Regex | `# regex: {"pattern":"...","flags":"g","replacement":"...","tests":[]}` then text. Match highlights, numbered/named captures, replacement preview and expected-match tests. Disposable worker: 100 ms execution budget after startup; 200k input / 2k pattern / 1,000 match limits. Bounded replacement output. |
| JSON | Validated source, expandable tree, parse errors and JSON Pointer. Tree display has depth/node limits; source remains intact. |
| Markdown | Safe subset: headings, lists, fenced code, HTTP(S) links and simple pipe tables. Raw HTML stays literal; images never fetch. Browser print/PDF. |
| Slides | Markdown split by standalone `---`; Left/Right navigation and optional `???` speaker notes. |
| Diagram | `[Input] -> [Process] -> [Output]` or `A -> B: label`; native SVG export. Maximum 100 source lines / 60 nodes. Deliberately smaller than Mermaid. |
| Outline | Searchable, foldable headings/indentation; connected SVG mindmap view/export. Maximum 1,000 displayed lines. |
| Chart | CSV label/value columns; native SVG bar/line charts with zero baseline and negative values. First 100 data rows. Calc can create a Chart note from results. |

Existing Diff adds Ignore Whitespace, Previous/Next Change, apply either complete
side, and Copy Unified Diff. Calc adds time units and safe integer bases:
`2h in min`, `0xff + 1 in binary`; results can be copied or charted. Board adds
filtering, counts and Move Up/Down. Store #tags and !high/!medium/!low in task text.

## Workbench

Transform Recipes preview up to 20 fixed operations before Apply. Operations cover
JSON/JSONL, sorted JSON keys, UTF-8 Base64/Base64url/hex, URL/HTML escaping, NFC,
line endings, CSV/TSV/Markdown-table conversion, deduplication, sorting and URL
tracking cleanup. No arbitrary scripts are evaluated. Undo restores applied text.

- Template Builder requires values for `{{name}}` placeholders.
- URL Inspector shows URL components and editable query pairs.
- Config Inspector parses .env/INI, duplicate keys, comparison and redacted value
  previews. Review the result; redaction is not a guarantee.
- Unicode Inspector shows code points, invisible characters and normalization.
- Date/Time handles ISO/Unix, timezones, duration addition and date differences.
- Hash/UUID computes SHA-256 for text/files up to 20 MB and crypto UUIDs.
- JWT/Bearer and Basic authorization inspection only decodes data. Signatures,
  identities and server authorization are **not verified**.
- Text Analysis shows counts, line endings, duplicates, frequencies and filtering.

## Local Recovery And Portability

At 6,000 URL characters the drawer offers snapshots or standalone HTML. Nothing is
automatically stored. Save Local Snapshot writes the complete URL to browser-scoped
IndexedDB. Recent/Pinned offers Open, Pin/Unpin and Delete; limit 100 snapshots.
Plaintext snapshots require confirmation. Protected snapshots store ciphertext and
generic titles only, never keys/passphrases. Browser storage can be cleared/evicted.

Download Standalone HTML embeds the complete app, notices and bundle into one
offline file. Encryption is preserved; protected exports require the passphrase.
Save as HTML remains a plain read-only text export with decrypted-export consent.
Earlier snapshots/exports are not updated when you edit or wipe current text.

HashBeam generates a black/white QR with quiet border for URLs up to 2,500 UTF-8
bytes. Dense codes may require a larger screen or fail on a phone. Save PNG, scan
PNG/JPEG/WebP (8 MB / 20 megapixel limits), or explicitly request camera access.
Tracks stop on close, hide and exit. Review decoded links before explicit import.
No shortening server or runtime CDN. Physical phone/camera compatibility requires
device testing beyond synthetic browser camera checks.

Related tabs use BroadcastChannel revision metadata. Divergence offers comparison,
never automatic overwrite. Source transfer needs an explicit request and approval
in the other tab. Protected sources remain ciphertext until explicitly unlocked
for comparison. Clipboard reading requires a button. This is local conflict
detection, not cross-device sync or automatic merge.

Share Preview states bundled note count, protection, mode and URL size, with
payload/compression statistics. Every bundle link includes every note.

Copy Decrypted & Wipe Active waits for clipboard success, removes only the active
note and its undo history, and retains other notes and encryption. Last-note wipe
clears the current hash. Clipboard failure preserves text. It cannot enforce
read-once access, revoke old links, erase earlier browser history, delete snapshots,
clear the clipboard automatically or guarantee physical memory erasure.
Set Advisory Expiry adds a plain-text `# expiry-hint: ISO-date` line in Note view.
The drawer identifies expired hints. This is descriptive metadata, not timed
deletion or access control, and recipients can remove it.

## Development

Regenerate `standalone-shell.js` after source edits with
`node scripts/build-standalone.cjs`. It is shipped so export also works from disk.
Run `npm test` (builds template, stages allowlisted public assets, runs Chromium
tests). `node --test tests/ensure-pages-project.test.cjs` tests the deployment helper.
The isolated expansion test server uses port 4187, leaving the parent task's 4173
server untouched. QR libraries are the only third-party runtime exception; their
licenses, hashes and upstream sources are recorded in `vendor/README.md`.
