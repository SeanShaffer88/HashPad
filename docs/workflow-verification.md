# Workflow And Desktop Verification

Local candidate checks completed on December 3, 2026:

- 86 browser/module tests passed. Chromium and Firefox both exercised selection
  and link clipping, Unicode payloads and bookmarklet tab handling. WFBP tests
  cover active-note scope, reviewed fields, safe fences and Vault consent.
- 23 Pages provisioning-helper tests passed.
- Native Windows x64 Release build passed with MSVC 19.52.37029, Windows SDK
  10.0.28000.0 and pinned WebView2 SDK 1.0.4370.26. SDK SHA256 and Microsoft/NuGet
  author/repository signatures were verified before use.
- 12 owned-process checks passed against installed WebView2 158.0.4370.45:
  hidden start, offline app, host adapter, WFBP copy, public share links, native
  Vault round trip, remote request rejection, unsupported popup rejection,
  hide/show, optional hotkey registration/cleanup, single instance and Exit.
- Native canvas and drawer were visually inspected. The native Save dialog saved
  a synthetic standalone HTML note; Chromium reopened it offline with exact source,
  the public share base and no HTTP requests.
- Static package inventory/hash and x64 PE checks passed. Packages exclude Data,
  credentials, SDK archives and test profiles, and include required licenses.

The web API tests use controlled GM menu/tab adapters; no personal browser
extension was installed. Violentmonkey/Tampermonkey installation and browser-store
distribution remain manual. Camera hardware, screen readers, multi-monitor DPI,
older Windows/runtime versions, code signing and long-term soak tests were not
qualified. This is an unsigned desktop alpha, not a certified release.

The native host rejects app resource requests outside its private origin. This
does not certify absence of all engine/OS traffic. WebView2 required diagnostics
follow Windows policy. App-owned profile files were observed under the test
package's Data/TestProfile, with exports in Data/Exports. No whole-system file or
registry baseline was captured; OS-managed footprints and physical secret erasure
remain unqualified. Close hides an unlocked session without locking it.
