# HashPad Desktop (Beta)

A native Windows x64 tray host for the complete offline HashPad app. The executable
uses Win32 and the installed Microsoft Edge WebView2 Runtime; no Electron, Node,
.NET runtime or browser engine is bundled. WebView2 Runtime is required and is not
automatically installed. Version **0.1.0-beta.1** is an unsigned beta release,
qualified on Windows x64 with WebView2 158.0.4370.45 and 158.0.4370.61. See the
[beta verification report](https://github.com/SeanShaffer88/HashPad/blob/master/docs/desktop-beta-verification.md) for scope and limits.

[Download Windows x64 Beta Repack 1 ZIP](https://github.com/SeanShaffer88/HashPad/releases/download/v0.1.0-beta.1/HashPad-Desktop-0.1.0-beta.1-repack1-win-x64.zip)
or check the [package checksum and source revisions](https://github.com/SeanShaffer88/HashPad/blob/master/desktop/downloads/README.md).
Extract the entire ZIP into a writable folder, then open `HashPadDesktop.exe`.

Package revision **repack1** refreshes the bundled web assets and these guide links.
The native executable remains version **0.1.0-beta.1**, byte-identical to the original
beta; no native rebuild or new native qualification is implied. Original archives,
their provenance, and the existing beta tag remain unchanged.

## SmartScreen

This build is unsigned. No code-signing certificate exists for this project. Windows SmartScreen can warn on the first run.

1. Download the ZIP from the [Releases page](https://github.com/SeanShaffer88/HashPad/releases) only.
2. Compare the file hash with the [checksums and provenance](downloads/README.md) record.
3. Extract the full ZIP. Open `HashPadDesktop.exe`.
4. If SmartScreen shows a warning, click **More info**.
5. Check the file name. Click **Run anyway** only when the name and the hash match.
6. Never turn SmartScreen off.

Binary downloads live on the Releases page only. This tree keeps checksums and provenance records only.

## Use

Keep `HashPadDesktop.exe` beside its `app` folder and notices. Open it to show
HashPad. Closing the window hides it to the tray and keeps the active session in
memory. Click the tray icon to show it. The tray menu offers Show/Hide, Show Tools,
an optional Ctrl+Alt+H shortcut and Exit. The shortcut is off initially and exists
only while this process runs; collisions produce a message without changing the
system. Exit closes the window, unregisters the shortcut and removes the tray icon.
Nonempty sessions require confirmation before Exit; Keep Working is the default.
If the tray cannot be created, the window stays accessible instead of hiding.

Hiding keeps an unlocked note unlocked. Use **Lock Now** before hiding sensitive
work. Close-to-tray does not silently save or lock the note.

Use HashPad's share buttons for public links, Copy As WFBP for an agent blueprint,
and Local Recovery for explicit snapshots or standalone exports. Starting the app
does not silently restore or persist a plaintext scratchpad. `--tray` starts hidden.
A second launch of the same portable copy brings the existing window forward.

Browser reload/navigation commands cannot replace the active app. After a renderer
failure, Retry restores the last sealed URL held in memory; changes after that
save may be lost. This does not replace explicit snapshots or exports. A forced
process termination, OS shutdown or power loss can still discard unsaved work.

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
  Share links use the public HashPad origin. A document CSP blocks outbound fetch,
  socket and worker connections; the host also filters remote resource requests.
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

Qualification commands (use a new disposable package/profile for each run):

```powershell
node desktop/Test-Beta.cjs C:/Build/HashPad/package/HashPadDesktop.exe C:/Build/HashPad/evidence
node desktop/Test-Failures.cjs C:/Build/HashPad/package C:/Build/HashPad/fault-copies
```

The beta test deliberately crashes its own renderer and answers only owned test
dialogs. It uses CDP with `noDefaults: true` so automation cannot bypass the native
download picker; focus emulation is enabled explicitly for occluded test windows.
Never run diagnostic tests against personal notes or a daily-use profile.

Sources: Microsoft's [local-content mapping](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/working-with-local-content),
[privacy model](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy),
and [custom crash reporting](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2environmentoptions3).
