# HashPad Modules: One-Buffer Contract

Revised December 3, 2026 after direct user steering. This contract supersedes the earlier multi-workspace/draft design. One plaintext buffer powers Note, Diff, Calc, and Board. No hidden workspace maps, opaque shared task IDs, cached calculation results, or permanent top toolbar.

## Schema and Shared Buffer

The exact plaintext envelope is `{v:2,type:'note'|'diff'|'calc'|'board',mode:'edit'|'view',theme:'crimson'|'gruvbox'|'paper',enc:false,data:string}`. Encode its UTF-8 JSON with raw-deflate and unpadded URL-safe base64. All types share the same data string. Switching type changes interpretation only; it never silently rewrites, drops, or appends text. Note exposes the complete buffer, including delimiters, checklist headings, and calculation source.

Keep existing v1 and compressed legacy text-NUL-style imports. Translate imported text to Note without discarding content; retain safe legacy style through the existing bounded import boundary without adding forbidden v2 fields. Arbitrary decompressed non-envelope text stays literal. Recognized invalid v2 and recognized encrypted input report an error; they must not fall through to ordinary raw text. Existing malformed non-versioned, nonencrypted links may retain the graceful raw-fragment fallback.

Only the explicit required fields enter v2 output. Validate enums, booleans, string type, exact keys, and limits through explicit construction. Ordinary encoded input ceiling remains 2,000,000 characters and plaintext ceiling 4,000,000 bytes. Capture immutable buffer/type/mode/theme snapshots before asynchronous operations; revision checks prevent stale saves/loads from replacing newer edits or navigation. Shared edit/view links differ only in mode. View mode blocks every buffer mutation; Clone & Edit preserves the same buffer.

## Module and API Boundaries

Vanilla JavaScript, classic scripts, zero runtime dependencies, direct disk use, existing exact themes, export behavior, and offline PWA remain required. Pure modules do not start background work or access DOM/network/storage on import. Application owns the sole buffer, DOM, revision, undo, clipboard, and URL persistence.

| Module | Contract |
| --- | --- |
| Document Codec | `validateDocument(value)`, `encodeDocument(document)`, `decodeDocument(text)` produce strict one-buffer documents |
| Vault | `parseEnvelope(hash)`, `createSession(passphrase)`, `seal(document,session)`, `unlock(envelope,passphrase)`; generic failures |
| Diff | `splitDiff(text)`, `replaceDiffSide(text,side,value)`, `compareLines(left,right)` |
| Calc | `evaluateSheet(source,{basePx:16})` returns runtime results and variables only |
| Board | `parseBoard(text)`, `toggleTask(text,taskRef)`, `moveTask(text,taskRef,column)`; operations preserve unrelated source |

Existing pure Calc computational APIs can remain unchanged. An adapter supplies the shared source and discards cached outputs when serializing. All user text renders inertly with text nodes. No eval, Function, dynamic code, arbitrary HTML rendering, or user-controlled regular expressions.

## Drawer and Minimal UI

Place a compact four-segment Note / Diff / Calc / Board selector at the TOP of the existing collapsed Tools drawer. There is no permanent workspace header or navigation toolbar. The selected view consumes the familiar canvas. Keep Tools at its existing edge position; preserve keyboard shortcut, Escape, focus, inert collapsed state, mobile overlay, reduced motion, and exact Crimson/Gruvbox/Paper tokens.

Note detects Markdown task lines or exact `===` separator lines and offers a subtle footer action: Switch to Board or Switch to Diff. Detection never automatically changes type or content. An explicit switch is reversible and changes interpretation only. The footer must not overlap the last editor line or Tools.

Use `#typeSelect` or a labeled `[data-type]` button group for the drawer segments; preserve existing common/Pad IDs. Diff: `#diffLeft`, `#diffRight`, `#diffCompare`, `#diffResult`. Calc: `#calcSource`, `#calcBasePx`, `#calcResults`. Board: `#boardTitle`, `#boardTaskInput`, `#boardAddTask`, `#boardTasks`, task references in RAM only. Vault: `#vaultProtect`, `#vaultPassphrase`, `#vaultConfirm`, `#vaultUnlock`, `#vaultLockNow`, `#vaultPanel`, `#vaultStatus`. The single primary Share & Copy protection action reads Lock with Passphrase.

## HashDiff

Canonical boundary is the exact string `\n---HASHPAD_DIFF---\n`. Note shows both sides and boundary verbatim. Diff has labeled native Left / Before and Right / After inputs and aligned insertion/deletion/unchanged rows. Editing either side updates only that source range in the one buffer. An explicit Diff switch may also interpret one exact standalone `===` line as a comparison boundary, preserving that original separator. Split at the first canonical boundary; preserve every later boundary line verbatim within the right side. With no boundary, show the complete text on the left and an empty right; do not add a boundary until the user edits the right side.

Bound each side to 100,000 UTF-16 code units, 500 lines, and 10,000 units per line. Before allocation enforce `(leftLines+1)*(rightLines+1) <= 250000` for LCS. Equal choices prefer deletion before insertion. Over limit, keep input and show a limit state. Preserve trailing empty lines and literal whitespace. Stack labeled sides on narrow screens while retaining comparison relationships.

## HashCalc

The shared data string is calculation source ONLY. Results and variables are runtime-derived and never URL fields. Default px/rem base is 16. An adjustable base control must read and explicitly update the source directive `# rem-base: 20` (one valid directive, finite 0.1 through 1000). Editing the control updates that directive in the shared buffer as an undoable source edit; source parsing applies it before evaluating the sheet. Reject conflicting/malformed directives visibly. No RAM-only base changes may produce unreproducible shared results.

Use a bounded tokenizer/parser for numbers, unary signs, parentheses, + - * /, postfix %, earlier assigned variables, dollar amounts, and `in` conversions. Blank lines and lines beginning # are notes. Assignment identifiers match `[A-Za-z_][A-Za-z0-9_]{0,31}`; variables use Map; reject unknown/prototype-like names. Never evaluate JavaScript.

Percentage addition/subtraction is relative: `$45 * 3 + 12%` produces `$151.20`, `100 - 10%` produces 90. Standalone 12% is 0.12; multiplication uses a ratio. Support px/rem; `1440px in rem` is 90 rem at base 16. Decimal MB is 1,000,000 bytes and binary MiB is 1,048,576 bytes: `16MB in bytes` is 16,000,000. Dollar currency has no exchange rates. Enforce dimensional arithmetic, finite results, and division-by-zero errors. Ordinary floating-point rounding limits remain documented.

Limits: 200 lines, 1,000 characters per line, 256 tokens per line, nesting 32, 10,000 evaluation operations. Invalid lines show concise errors without discarding valid unrelated lines. Imported data is source, not a cache or executable result. Show source/results side by side on wide screens, stacked on mobile.

## HashBoard

The shared buffer is ordinary Markdown. Group Kanban tasks under `## Todo`, `## Doing`, and `## Done`; task syntax is standard `- [ ] Task` or `- [x] Task`. A plain checklist without headings renders as a checklist. Keep original headings, notes, blank lines, ordering, task text, and newline style when toggling individual tasks. Runtime task references include a source revision and offset; reject stale targets, reparse, and never edit an adjacent task accidentally. Do not add opaque IDs or hidden JSON to the URL.

In a plain checklist, toggling changes only its checked marker. In grouped Kanban, checking also moves the task line to Done; unchecking a task in Done returns it to Todo. Kanban moving transfers that task line to the selected existing section or creates the canonical section explicitly as the requested action requires; do not discard surrounding prose. Support native HTML5 card drag/drop between known columns, using an internal task reference and source revision. Reject stale references and external drops, files, arbitrary text, or HTML; never import drop content. Keep explicit Move buttons/selects as the keyboard and mobile fallback. Done movement checks the task; Todo/Doing movement unchecks it. Keep malformed/ambiguous Markdown visible in Note rather than silently normalizing all content. Bound rendered tasks to 200 and each task line to 500 characters; retain over-limit source with a visible message. Add/edit/remove are explicit, undoable, and view guarded.

## HashVault: Compact Authenticated Envelope

A locked URL uses `#vault1.` followed by raw-deflate/base64url of exactly `{v:2,type,mode,theme,enc:true,data:{salt,iv,ciphertext}}`. Type/mode/theme are intentionally visible metadata. Validate exact wrapper/data keys and all enum/base64 lengths before cryptographic work. Recognize the marker BEFORE decompression fallback; also recognize a decoded v2 `enc:true` wrapper without the marker as locked input. Neither can enter plaintext parsing after failure.

Encrypt the complete validated plaintext v2 wrapper as UTF-8 BEFORE any compression/base64 transport. Use native SubtleCrypto AES-GCM-256, 128-bit tag, a fresh 12-byte random IV per seal, a 16-byte random salt per new session, and PBKDF2-HMAC-SHA-256 exactly 600,000 iterations. These algorithms/parameters are fixed by v2; no attacker-supplied KDF work factor exists. Derived CryptoKey is nonextractable, used only in memory. Salt and IV are unpadded base64url. Wrapper decompression is explicitly capped at 6 MB; authenticated inner plaintext remains capped at 4 MB.

AAD bytes are exactly `new TextEncoder().encode(JSON.stringify(['HashVault',2,type,mode,theme,'PBKDF2-SHA256',600000,'AES-GCM-256',128]))`. Construct this fixed-order array from validated metadata. After authentication, strictly validate inner `enc:false` v2 wrapper and compare its type/mode/theme/version to the authenticated outer values. Any mismatch fails locked. Fresh seal after mode/theme changes recomputes the header and inner payload.

Lock with Passphrase opens native modal fields for passphrase and confirmation, then encrypts and copies the encrypted URL while leaving the local document visible/unlocked. Establish a protected memory session and replace the current URL with the encrypted snapshot so subsequent autosaves/shares stay encrypted; do not silently return to plaintext. The button may be reused to rekey and copy. A secondary Lock Now action commits the latest encrypted single-buffer snapshot, then clears editor/viewer/diff/results/board/undo/clipboard-fallback/password DOM and key references. No draft Map exists. Failure preserves recoverable unlocked state and ciphertext URL; never falsely report locked status.

Clear passphrase fields immediately after derivation; no passphrase or key in URL, storage, logs, or title. Protected documents keep a generic title. Wrong password, tampering, invalid envelopes, and inner mismatch return a generic Could not unlock this link message and retain ciphertext. Missing SubtleCrypto fails Vault closed while ordinary Note remains usable. Clipboard failure uses a clearly labeled manual encrypted-link fallback; Lock Now clears it. Decrypted copy/export is explicitly labeled and confirmed. Removing protection requires an explicit confirmed action. Navigation invalidates async work and clears secrets immediately.

A strong passphrase matters; no recovery service exists. Protection cannot erase earlier plaintext copied links, browser history, exports, screenshots, or compromised-device exposure. Reference removal is best-effort, not guaranteed physical memory erasure. No new backend/authentication flow is introduced.

## Verification and Delivery

1. Exact compact schema and all four type round trips; prove only one data string, no hidden drafts/caches, v1/legacy import, malformed versions/encrypted no-fallback behavior, and Unicode.
2. One-buffer type switching preserves bytes, Note contains both Diff sides, explicit smart offers never auto-convert, Diff edits preserve original boundaries, and Board toggles/moves preserve unrelated Markdown.
3. Calc confirmed percentages, variables/conversions/base defaults, MB versus MiB, dimensions/errors, source-only persistence, and every parser budget.
4. Real SubtleCrypto round trips for each type, randomized IVs, wrong password/tampered tag/header, exact inner/outer match, nonextractable key, KDF fixed work, crypto missing, protected autosaves, encrypt-and-copy unlocked state, Lock Now scrubbing, failure preservation, and async revision races.
5. Existing Pad tools/exports/themes, read-only guards, clone/back/navigation, clipboard fallback, responsive 320/768/1024/1440 widths, keyboard focus, classic file opening, offline project-subpath PWA/cache ownership, and production asset allowlist.
6. Independent final review and passing CI; report untested engines, devices, screen readers, hosting, and installation honestly.

Review mockup: outputs/hashpad-modules-mockup.html. Mockup demonstrates interpretation switching, top-of-drawer segments, smart offers, side-by-side layouts, and protection modal only; it runs no cryptography or real URL persistence.

## Sources and Applicable Skills

[MDN deriveKey](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey) documents password derivation/AES interfaces. [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) supports the selected PBKDF2-HMAC-SHA-256 600,000 work factor; it does not establish FIPS certification or a complete encryption threat model. [Chrome client-side encryption guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/security/client-side-encryption) was consulted; no volatile single-engine feature is adopted.

Activated `api-and-interface-design/SKILL.md`: contract first and validate external boundaries. Activated `security-and-hardening/SKILL.md`: threat model, inert rendering, secret handling, and bounded hostile input. Existing Caveman/UI skills remain applicable. This superseding user contract takes precedence over the previous multi-draft architecture.
