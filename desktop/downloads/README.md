# Portable Desktop Download

[Download HashPad Desktop 0.1.0-beta.1 For Windows x64](https://github.com/SeanShaffer88/textarea/releases/download/v0.1.0-beta.1/HashPad-Desktop-0.1.0-beta.1-win-x64.zip).

Extract the entire ZIP into a writable folder and run `HashPadDesktop.exe`.
Installed Microsoft Edge WebView2 Runtime is required. Keep the bundled `app`
folder and notices beside the executable. This is an **unsigned beta release**;
see the [desktop guide](../README.md) and [qualification report](../../docs/desktop-beta-verification.md).

The ZIP contains 35 files, including the offline app and license notices. It
excludes user profiles and notes. Its source is commit
[`5a95f0b55ebfd60ca6726c2f2ca8b03c7f581694`](https://github.com/SeanShaffer88/textarea/commit/5a95f0b55ebfd60ca6726c2f2ca8b03c7f581694).
Later repository documentation can change independently of this fixed package.

ZIP size: **467,362 bytes**. SHA256:

```text
dcbb9070b8618d443a99dc0a03e9418e586250fb414c4a9d7f1b3766394a216d
```

Verify with PowerShell:

```powershell
Get-FileHash ./HashPad-Desktop-0.1.0-beta.1-win-x64.zip -Algorithm SHA256
```

The executable is 409,600 bytes, SHA256
`37ee711af4800c61fe31581cdce480a42ba8abbc1152603a595177ca26484f0d`.
The [provenance](provenance.json) and [checksum file](SHA256SUMS.txt) bind this
download to its exact source and verification scope. The [GitHub prerelease](https://github.com/SeanShaffer88/textarea/releases/tag/v0.1.0-beta.1)
provides the ZIP, release notes and release-specific checksums. The repository copy
remains available for source/artifact comparison. This is not a signed installer.

The previous [alpha archive](HashPad-Desktop-alpha-win-x64.zip) remains available
for historical comparison, with its original [provenance](provenance-alpha.json).
The [pre-branding beta candidate](HashPad-Desktop-0.1.0-beta.1-legacy-url-win-x64.zip)
and its [provenance](provenance-legacy-url.json) retain the previous share address
for reproducibility; use the current release ZIP for HashPad-branded links.
Use the beta release for testing the fixes described in the qualification report.
