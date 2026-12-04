# Desktop Beta Candidate Verification

Version **0.1.0-beta.1**, Windows x64, December 4, 2026. This candidate is ready
for beta testing on the qualified platform; it is unsigned and is not a claim of
production certification or broad Windows/runtime compatibility.

## Fixes

- Exit now warns before discarding source, encrypted sessions or workspace tabs.
  The guard reads canonical state, including changes awaiting URL compression.
  No new automatic plaintext persistence was added.
- Browser reload/local-file navigation cannot replace the working canvas.
- Native file/camera/error dialogs run after WebView callbacks return. Download
  and permission events retain deferrals through native UI completion.
- Renderer failure offers recovery from the last sealed in-memory URL. Explicit
  local encrypted snapshots survive a complete host-process restart.
- HTML CSP blocks outbound fetch, WebSocket and worker connections. Resource
  filtering alone did not block WebSockets. The policy ships in the HTML because
  virtual-host mapping bypasses the main response-interception path.
- Malformed signed/overflowing diagnostic ports are rejected. Incomplete packages,
  unusable data paths, junction redirects and missing runtimes fail clearly with
  nonzero exit codes. Tray registration failure leaves the window accessible.
- Opening Regex view no longer silently adds or rewrites a source header.
- Startup uses a heap buffer for the long executable path. MSVC analysis no longer
  reports the previous large-stack or entry-point annotation warnings.

## Completed Checks

| Gate | Result |
| --- | --- |
| Real native qualification | 24 groups passed, including 11 malformed CLI cases, all 12 canvases offline, Unicode source, undo, sharing, WFBP, Exit cancel/confirm, reload protection, resize, repeated visibility cycles, tray-recreation notification, hotkey cleanup, single instance, network boundaries, permission denial, native export save/cancel, Vault, multi-note snapshot restart, and a deliberately crashed renderer |
| Startup/portability faults | 8 groups passed: required script/app folder missing, data path occupied, profile junction rejection and untouched target, unavailable runtime, Unicode/spaced paths, simultaneous isolated copies, and clean empty-session exit |
| Browser/module regressions | 87 passed, including new Regex/source and canonical desktop exit-state coverage |
| Provisioning helper | 26 passed, including assigned-hostname validation |
| Dependency audit | No reported advisories in the committed npm lock graph, including dev dependencies; not a universal security certification |
| Native build | MSVC 19.52.37029, Windows SDK 10.0.28000.0, CMake 4.4.4; Release x64 with static CRT |
| Static native analysis | Separate `/analyze /EHsc` build passed with no compiler/analysis warnings |
| SDK provenance | Microsoft.Web.WebView2 1.0.4370.26, pinned SHA256 and Microsoft/NuGet signatures verified |

Qualification ran against installed WebView2 **158.0.4370.45**, Windows build
**10.0.26300**, using disposable copies and synthetic notes. CDP uses `noDefaults`
to preserve the native download handler; focus emulation permits testing an
occluded window. Camera denial used a fake media device; no real camera was opened.

The initial candidate's 24 native groups were rerun successfully after the
installed runtime updated to **158.0.4370.61**. Before publication, the app and
Windows ZIP were updated to share through **https://hashpad-c9l.pages.dev/**.
That final build passed all 24 groups again on 158.0.4370.61, plus 87 browser/module
tests and 26 provisioning-helper tests. The prior candidate remains archived as
the legacy-URL ZIP; final source and hashes are in the current provenance file.

## Idle Resources And State

On the initial candidate, six samples measured the host plus six profile-matched WebView2 processes, without
CDP attached: three hidden and three shown, about five seconds each after warmup.
CPU counters showed no increment during those intervals; this does **not** prove
zero idle overhead. Combined working set was approximately **305–343 MiB**; private
bytes approximately **139–185 MiB**. No process churn occurred. Shown does not
guarantee foreground or lack of occlusion; desktop/power conditions were not fully
controlled. No performance improvement relative to alpha is claimed.

App-owned profile/export writes were observed under each disposable package's
`Data` directory. Package inventories exclude all such data. Exit removed the
owned host and its WebView2 process group. No whole-system registry/file baseline
was captured, and Microsoft runtime/OS-managed diagnostics remain outside this
portable-state assertion.

## Limits And Beta Feedback

This is one-machine software qualification. Physical camera scanning, screen
readers, multi-monitor DPI transitions, older Windows/runtime versions, OS shutdown,
power loss and long-term soak remain unqualified. Toolkit UI Automation scopes to
the native process and cannot certify the separate WebView child-process tree.
Browser role/label checks do not replace assistive-technology testing.

Hiding retains an unlocked session; use Lock Now first for sensitive work. Crash
recovery restores the last sealed URL, so later unsaved changes can be lost. Forced
exit and power loss can discard the whole unsaved session. Save snapshots, exports
or share links explicitly. Existing plaintext history/exports are not erased by
Vault. The executable is unsigned and requires an installed WebView2 runtime.

Source and archive hashes are recorded in
[`desktop/downloads/provenance.json`](../desktop/downloads/provenance.json).
Native tests are reproducible with `desktop/Test-Beta.cjs` and
`desktop/Test-Failures.cjs`; `desktop/Measure-Idle.ps1` records bounded process-group
measurements. Source review and static analysis support these checks; no independent
security certification is claimed.

Primary references: [WebView threading and deferrals](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/threading-model),
[local-content hosting](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/working-with-local-content),
[MSVC code analysis](https://learn.microsoft.com/en-us/cpp/build/reference/analyze-code-analysis),
and [WebView2 privacy](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy).
