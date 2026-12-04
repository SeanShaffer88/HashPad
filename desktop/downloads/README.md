# Portable Desktop Download

[Download HashPad Desktop For Windows x64](https://github.com/SeanShaffer88/textarea/raw/refs/heads/master/desktop/downloads/HashPad-Desktop-alpha-win-x64.zip).

This is the tested, unsigned **0.1.0 alpha** package. Extract the entire ZIP into
a writable folder and run `HashPadDesktop.exe`. Installed Microsoft Edge WebView2
Runtime is required. Keep the bundled `app` folder and notices beside the executable.
See the [desktop guide](../README.md) for tray behavior, storage and privacy.

The package contains 35 files, including the offline app and required license
notices. It excludes user profiles and notes. Its source is commit
[`8354138512fb2983c3e3c980aef6e45b4f3c8d7e`](https://github.com/SeanShaffer88/textarea/commit/8354138512fb2983c3e3c980aef6e45b4f3c8d7e).
Later repository documentation may change independently of this fixed package.

ZIP size: 454,785 bytes. SHA256:

```text
12e8abb1df43f9dd3c48bebeba1c70687541c41d7e9baa268483279fc63d9d92
```

Verify with PowerShell:

```powershell
Get-FileHash ./HashPad-Desktop-alpha-win-x64.zip -Algorithm SHA256
```

The executable is 372,736 bytes, SHA256
`3dc7f117e2d064c4b456f0868fef3bf7c6ea134267c928bb1ccbeb7de4034f0b`.
The machine-readable [provenance](provenance.json) and [checksum file](SHA256SUMS.txt)
bind this download to its source and verification scope. Read the
[verification limits](../../docs/workflow-verification.md) before relying on broader
platform compatibility. This repository download is not a signed installer or a
published GitHub release.
