# Desktop Beta Qualification

Target: Windows x64 portable package, native Win32 host and installed WebView2.
Use isolated copies and synthetic data. Keep the parent checkout untouched.

## Confirmed Alpha Issues

- A WebSocket reached an owned loopback sink despite the resource filter. Add a
  document CSP that also covers workers and socket connections. Ship it in the
  HTML: virtual-host mapping bypasses the main response-interception path.
- A negative wrapped diagnostic-port argument was accepted. Accept decimal digits
  only and validate before conversion.
- Exit destroyed a nonempty session without warning. Add a discard guard with
  Keep Working as the default; do not add automatic plaintext persistence.
- Download/camera/error dialogs can run inside WebView callbacks. Microsoft forbids
  nested modal loops there. Use deferrals and posted UI work.
- Renderer failure has no recovery path. Offer recovery of the last sealed URL in
  memory, warning that later unsaved changes may be lost.

## Gates

Build and test exact native inputs. Exercise ordinary and encrypted multi-note
workspaces, every canvas, keyboard editing/undo, hidden/minimized/show cycles,
tray recreation, single instance, exit cancel/confirm, permission denial, native
export save/cancel, snapshot reopen across process restart, renderer crash/recovery,
malformed CLI, startup failures, path spaces/Unicode, and per-copy isolation.

Measure repeated hidden/visible native process-group CPU/memory intervals, inspect
declared profile/export writes, and check shutdown for owned orphan processes.
Run full web regressions, native tests, dependency audit and package/hash checks.
Confirm beta package bytes and source provenance after GitHub publication.

Do not equate one-machine beta testing with signing, hardware-camera, screen-reader,
older-runtime, multi-monitor DPI or full-system footprint certification.

Sources: [WebView2 threading/deferrals](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/threading-model),
[DownloadStarting deferral](https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2.downloadstarting),
and the locally pinned WebView2 SDK headers.
