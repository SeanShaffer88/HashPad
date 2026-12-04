# Workflow And Capture Contract

This extends the existing standalone HTML export with an active-note WFBP handoff,
an explicitly invoked bookmarklet/userscript clipper and a Windows tray host.

## Boundaries

- `workflow.js` owns deterministic WFBP formatting and safe public share URLs.
- `clipper.js` owns one self-contained capture function. Generated bookmarklets and
  the userscript use that same implementation; no remote script loader or CDN.
- `workflow-ui.js` owns drawer/command palette controls. Copies preserve existing
  Vault confirmation; no document is automatically sent to an AI service.
- `desktop/` is a native Win32/WebView2 host of the staged public app. No Electron,
  Node or .NET runtime ships. Installed Microsoft WebView2 is required. Native
  tray, close-to-tray, explicit Exit and optional temporary hotkey use OS events.
- Desktop maps bundled files to a private virtual HTTPS host for secure-context
  APIs. Share links target the public HashPad URL, never the private desktop host.
- Desktop app-owned browser data stays under the portable package's Data folder.
  Explicit exports go to a user-selected path. No autorun, protocol registration,
  service, scheduled task or machine settings change is introduced.
- App resources are local; external HTTP(S) links open only on explicit user
  actions in the user's browser. Other schemes and unexpected resource requests
  are rejected. No arbitrary shell commands or native RPC bridge are exposed.

## Privacy And Runtime Exception

HashPad adds no analytics. WebView2 is a Microsoft-managed browser runtime with
required diagnostics governed by Windows/runtime policy. The host cannot promise
zero runtime-level diagnostics and does not change global Windows privacy settings.
Custom crash upload and local-page SmartScreen checks are disabled where supported;
the host rejects remote content. See Microsoft's
[data/privacy documentation](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy).
Runtime and OS-managed artifacts are separate from app-owned portable data; the
footprint report must distinguish declared containment from observed writes.

## Capture And Handoff

Clipper reads only selected visible page text or selected HTTP(S) links on demand.
No form values, cookies, storage, background uploads or automatic page capture.
Source-page query/fragment and credentials are omitted. Link URLs selected by the
user are preserved. Text/links and URL sizes are bounded; errors keep the page
untouched. Userscript menu actions use GM_openInTab after compression; bookmarklets
reserve their tab synchronously to avoid popup blockers. No unsafe origin RPC.

Clips are plaintext until protected in HashPad. WFBP uses Goal, Context, Constraints,
Output Format and Verification plus fenced Source Material. Dynamic fences preserve
literal source containing Markdown fences. Users review/copy; no agent executes
automatically and no external AI API is configured.

## Gates

Verify browser regression tests, WFBP formatting/protected-copy guards, clipper
Unicode round trips and selected-link filtering, blocked-popup/fallback handling,
Chromium/Firefox capture where available, native build and real WebView2 runtime,
tray hide/show/exit, single instance, private/public URL mapping, network boundary,
portable data location and clean shutdown. Test with owned synthetic documents.
No global hotkey/profile/browser extension installation without explicit user action.
