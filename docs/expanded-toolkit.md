# HashPad Expanded Toolkit Contract

The canvas remains full bleed. Utilities live in the drawer and Ctrl+K palette.
Plain text is canonical; derived views never execute document HTML or JavaScript.
Existing v2 URLs stay readable. A v3 workspace stores `{id, active, notes}` in
`data`, with notes `{id,title,type,data}`. It uses the existing mode/theme flags.
Single notes retain v2 until a second note is added. Vault encrypts the complete
workspace; keys and passphrases never enter local snapshots or BroadcastChannel.

## Delivery Gates

- Grid, Regex, Markdown, Slides, Diagram, Outline, Charts and JSON are text views.
- Transform recipes preview before apply. Encoding, URL, config, Unicode, time,
  hashing, token, template and text-analysis tools run locally.
- Regex uses a disposable worker, 100 ms execution budget and bounded output.
- Explicit local snapshots use IndexedDB with Recent/Pinned controls. Large URLs
  offer recovery; plaintext is never automatically persisted.
- QR encoder and decoder are bundled and carry upstream notices. No CDN. Camera
  opens only on request; stop tracks on close/pagehide/hidden. Decoded links require
  explicit import and must be HTTP(S) HashPad fragments, never executable schemes.
- Divergence detection sends metadata only, asks before sharing a source between
  tabs, and never replaces a draft automatically. Clipboard reading is explicit.
- Wipe follows successful clipboard write, clears the active note only, preserves
  other notes and protection, and cannot revoke old links, snapshots or history.
- Standalone HTML embeds the complete app and document, preserving encryption.
- Share preview states the number of bundled notes, mode, protection and URL size.
- Verify pure functions, v2/v3 compatibility, encrypted bundles, asynchronous wipe,
  worker timeout, QR round trip, export reopen, offline shell and responsive UI.

## Boundaries

No backend, telemetry, cloud sync, external fonts or runtime network dependencies.
Local snapshots are opt-in and browser scoped. Read-only is a presentation mode.
Expiry is a hint, not access control. JWT inspection does not verify signatures.
Markdown is a safe subset; diagram syntax is deliberately smaller than Mermaid.
Desktop tray hosting, browser clipping and reviewed WFBP handoff are specified in [Workflow And Capture](workflow-companion.md).

Modules: `snapshots.js` owns snapshot storage; `viewer.js` owns the read-only
viewer; `autolock.js` owns the auto-lock timer; `workspace.js` owns wire validation; `toolkit.js` owns pure transforms and
parsers; `toolkit-ui.js` owns derived canvases; `extras.js` owns browser adapters
(storage, camera, channel, downloads and palette); `app.js` owns URL/Vault state.
Skills: frontend-ui-engineering (native controls and responsive finish gate),
api-and-interface-design (contract first), security-and-hardening (validate input,
encode output, map trust boundaries). No delegated agents in this side conversation.
