# Workflow And Browser Capture

## Copy A Coding Blueprint

Open Tools → Workflow & Capture. **Copy As WFBP** wraps the active note immediately.
**Agent Handoff** lets you review and edit Goal, Context, Constraints, Output
Format and Verification before copying. Source Material retains the exact note
inside a safe Markdown fence. Other workspace notes are excluded. Paste the result
into your chosen coding agent; HashPad does not execute it or call an AI API.

Protected notes require confirmation before plaintext copying. The encrypted URL
stays encrypted. Closing or locking scrubs the review dialog's fields.

## Install A Clipper

Open **Browser Clipper**. The default destination is the public HashPad site; you
can enter your own HTTP(S) deployment and choose Update Destination.

- Bookmarklet: drag **Clip Selection To HashPad** or **Clip Selected Links To
  HashPad** into your browser's bookmarks toolbar. You can also copy the selection
  bookmarklet code into a bookmark's URL field.
- Userscript: install the default `.user.js` link using Violentmonkey or
  Tampermonkey, or download the generated userscript for your custom destination.
  The extension menu exposes both capture actions. Installation is manual.

On another page, select text or a region containing links, then invoke the bookmark
or userscript menu action. A new tab opens with an editable HashPad note containing
the page title, source URL and selection. Source query strings, fragments and
credentials are omitted. Selected link query strings remain part of those links.

Only HTTP(S) links are collected; hidden, duplicate and credential-bearing links
are excluded. Capture does not read form values, cookies or browser storage.
Nothing runs automatically. The URL fragment contains plaintext until you protect
it in HashPad; browser history, extensions and recipients can retain the link.

Limits: 100,000 selected characters, 200 selected links, 200,000 output characters,
and 150,000 URL characters. Practical sharing limits can be much smaller. Native
raw-deflate compression is preferred; unavailable compression falls back to a raw
percent-encoded note. Popup blocking reports an error without navigating the
source page. Some sites block bookmarklets through Content Security Policy; use
the userscript where allowed. Browser-internal pages and PDF viewers may restrict
selection or scripts.

## Desktop And Portable Files

The [Windows tray companion guide](../desktop/README.md) describes the unsigned
alpha package, runtime requirement and portable data paths. The web/PWA version
continues to work independently. **Download Standalone HTML** creates one offline
file with the complete workspace. Share links copied from desktop or standalone
files target the public deployment.

## Reuse And Provenance

`workflow.js`, `clipper.js` and `workflow-ui.js` are original MIT-licensed modules
under the repository's [license](../LICENSE). They add no third-party browser
runtime dependencies. The native host uses the pinned Microsoft SDK listed in
`desktop/sdk-lock.json`; its license and notice ship with packages.
