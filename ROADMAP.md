# HashPad roadmap

This fork of [textarea](https://github.com/antonmedv/textarea) offers notes, diffs, and small workspaces in a browser. The [README](README.md) labels the Windows tray download as a beta.

## v0.2.0 — Hardening batch (2026-12-13)

Status: in progress.

- Split the core code into focused modules. `viewer.js` holds the read-only viewer and safe style rules. `snapshots.js` holds local snapshot storage. `autolock.js` holds the auto-lock timer. Script load order stays the same in effect. The app still uses classic scripts. It still opens from `file://`. It still has no runtime build step.
- Add ESLint, Prettier, and a basic JSDoc type check. Each check runs in CI.
- Add unit tests for the vault and the wire format. The tests run with `node:test`. They sit beside the Playwright suite. They do not replace it.
- Add an Auto-Lock option to HashVault. The user picks an idle time. The default is off. The app seals the latest text first, then locks. A failed seal keeps the work open.
- Move binary downloads to GitHub Releases only. The tree keeps checksums and provenance records only.
- Tighten the Content Security Policy. Scripts and styles come from the app files only. The standalone export keeps a documented exception. Its embedded copy must run its own inline scripts and styles.
- Document the unsigned Windows build. The README and the desktop guide state the SmartScreen steps in full.
- Update the fork copyright in `LICENSE`. The original MIT copyright stays.
- Add `CONTRIBUTING.md`, issue templates, Dependabot, and `SECURITY.md`.

## v0.2.1 — Share link checks (next)

- Check that an ordinary share link reopens the same workspace without changing existing notes.
- Make clear what a share link contains, when to use encryption, and what is saved on this computer.
- Add a regression test for each broken link shape found in the checks.

## v0.3.0 — Desktop beta recovery (planned)

- Check browser updates and the Windows tray build separately.
- Test recovering local drafts before describing the tray build as stable.
- Publish the tray build only through GitHub Releases. Keep checksums and provenance in the tree.
- Keep the SmartScreen note in the release notes. The build stays unsigned. No signing certificate exists for this project.

## Later

- Keep the browser experience usable without a desktop install.
- Keep the wire format stable. A format change needs a new version field and a reader for the old format.
- Review the Content Security Policy at each release. Remove an exception only when a test proves the app still works.
