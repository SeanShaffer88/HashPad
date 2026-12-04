# Portable Desktop Download

[Download HashPad Desktop 0.1.0-beta.1 For Windows x64](https://github.com/SeanShaffer88/textarea/releases/download/v0.1.0-beta.1/HashPad-Desktop-0.1.0-beta.1-win-x64.zip).

Extract the entire ZIP into a writable folder and run `HashPadDesktop.exe`.
Installed Microsoft Edge WebView2 Runtime is required. Keep the bundled `app`
folder and notices beside the executable. This is an **unsigned beta release**;
see the [desktop guide](../README.md) and [qualification report](../../docs/desktop-beta-verification.md).

The ZIP contains 35 files, including the offline app and license notices. It
excludes user profiles and notes. Its source is commit
[`3a9b032bbbba59378013d25f56f97d8dab6baca9`](https://github.com/SeanShaffer88/textarea/commit/3a9b032bbbba59378013d25f56f97d8dab6baca9).
Later repository documentation can change independently of this fixed package.

ZIP size: **467,389 bytes**. SHA256:

```text
71d403481ff66d8f3a9bf0ab3f19d23fa4f62b31b04ac313ce9432c9aaa7fdde
```

Verify with PowerShell:

```powershell
Get-FileHash ./HashPad-Desktop-0.1.0-beta.1-win-x64.zip -Algorithm SHA256
```

The executable is 409,600 bytes, SHA256
`ec1d659b5d647083da50653ed13156a6e35b6172bef58bc44cebda20539e68b6`.
The [provenance](provenance.json) and [checksum file](SHA256SUMS.txt) bind this
download to its exact source and verification scope. The [GitHub prerelease](https://github.com/SeanShaffer88/textarea/releases/tag/v0.1.0-beta.1)
provides the ZIP, release notes and release-specific checksums. The repository copy
remains available for source/artifact comparison. This is not a signed installer.

The previous [alpha archive](HashPad-Desktop-alpha-win-x64.zip) remains available
for historical comparison, with its original [provenance](provenance-alpha.json).
Use the beta release for testing the fixes described in the qualification report.
