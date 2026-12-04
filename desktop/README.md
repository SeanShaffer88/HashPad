# HashPad Desktop (Alpha)

A native Windows x64 tray host for the complete offline HashPad app. The executable
uses Win32 and the installed Microsoft Edge WebView2 Runtime; no Electron, Node,
.NET runtime or browser engine is bundled. WebView2 Runtime is required and is not
automatically installed. The Windows native host is alpha; no signing or release
certification is claimed.

[Download Windows x64 ZIP](https://github.com/SeanShaffer88/textarea/raw/refs/heads/master/desktop/downloads/HashPad-Desktop-alpha-win-x64.zip)
or check the [package checksum and source revision](downloads/README.md).
Extract the entire ZIP into a writable folder, then open `HashPadDesktop.exe`.

## Use

Keep `HashPadDesktop.exe` beside its `app` folder and notices. Open it to show
HashPad. Closing the window hides it to the tray and keeps the active session in
memory. Click the tray icon to show it. The tray menu offers Show/Hide, Show Tools,
an optional Ctrl+Alt+H shortcut and Exit. The shortcut is off initially and exists
only while this process runs; collisions produce a message without changing the
system. Exit closes the window, unregisters the shortcut and removes the tray icon.

Hiding keeps an unlocked note unlocked. Use **Lock Now** before hiding sensitive
work. Close-to-tray does not silently save or lock the note.

Use HashPad's share buttons for public links, Copy As WFBP for an agent blueprint,
and Local Recovery for explicit snapshots or standalone exports. Starting the app
does not silently restore or persist a plaintext scratchpad. `--tray` starts hidden.
A second launch of the same portable copy brings the existing window forward.

## Storage And Privacy

- App-owned browser state is under `Data/WebView2` beside the executable. Snapshots
  remain there until explicitly deleted or the portable data folder is removed.
- A writable package folder is required. The app never falls back to an unrelated
  user-profile directory. Different package copies have separate profiles.
- Downloads use a native Save dialog. The user explicitly chooses the destination.
  Default export paths do not silently write into Downloads.
- No autorun entry, custom protocol, service, scheduled task or global settings
  change is made. The optional hotkey is temporary.
- Local files use a private virtual HTTPS origin for crypto/clipboard/storage APIs.
  Share links use the public HashPad origin. Remote resource requests are blocked;
  explicitly clicked HTTP(S) links open in the user's normal browser.
- The native host exposes no host objects or arbitrary native message bridge.
  Browser password saving/autofill and SmartScreen checks for local content are
  disabled. Microphone/geolocation/unsolicited permissions are denied; camera use
  requires a native consent dialog.
- HashPad adds no analytics. **WebView2 has Microsoft-managed required diagnostic
  data** governed by Windows/runtime policy. Global privacy settings are untouched.
  Custom crash upload is disabled; runtime/OS-managed caches and diagnostics are
  separate from app-owned portable state. This is not a guarantee of zero OS writes.
- Unprotected notes/URLs and browser history can remain in the profile. Vault
  protects new links but cannot erase previously stored plaintext or exports.

## Build

Requirements: Windows x64, MSVC with C++20 and Windows SDK, CMake 3.24+, Node for
refreshing web artifacts, and .NET SDK only for NuGet package signature verification.
No restore or compiler installation happens implicitly.

```powershell
# Choose new writable SDK/build/package directories.
pwsh -File desktop/Get-Sdk.ps1 -Destination C:/Build/HashPad/sdk
node scripts/build-clippers.cjs
node scripts/build-standalone.cjs
node tests/stage-site.cjs
cmake -S desktop -B C:/Build/HashPad/native -A x64 -DWEBVIEW2_SDK_DIR=C:/Build/HashPad/sdk
cmake --build C:/Build/HashPad/native --config Release
pwsh -File desktop/Package.ps1 -Executable C:/Build/HashPad/native/Release/HashPadDesktop.exe -SitePath dist -SdkPath C:/Build/HashPad/sdk -Destination C:/Build/HashPad/package
```

The SDK version, package digest and signature provenance are in `sdk-lock.json`.
Redistribution includes the SDK notices and the existing web/QR licenses. The
package script accepts only the canonical public allowlist and a new destination;
it never includes a previous Data folder or personal notes.

`HashPadDesktop.exe --probe-runtime` prints the installed runtime version without
opening a window. `--test-port N` is an explicit developer-only CDP diagnostic mode
bound to localhost with a separate `Data/TestProfile`; it is off by default. Do not
use diagnostic mode with personal notes. Native lifecycle tests use a disposable
copy, synthetic data and owned-process window messages.

Sources: Microsoft's [local-content mapping](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/working-with-local-content),
[privacy model](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy),
and [custom crash reporting](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2environmentoptions3).
