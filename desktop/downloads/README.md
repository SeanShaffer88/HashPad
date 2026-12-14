# Portable Desktop Download

[Download HashPad Desktop 0.1.0-beta.1 Repack 1 For Windows x64](https://github.com/SeanShaffer88/HashPad/releases/download/v0.1.0-beta.1/HashPad-Desktop-0.1.0-beta.1-repack1-win-x64.zip).

Package revision **repack1** refreshes the bundled web assets and guide links. Its native executable remains the original unsigned **0.1.0-beta.1** Windows x64 beta, unchanged byte-for-byte. Extract the complete wrapper folder into a writable location and run HashPadDesktop.exe. Installed Microsoft Edge WebView2 Runtime is required.

New ZIP: **468,327 bytes**, **35 files**. SHA256: **84f9841b92b25dc2e37605c1a355c92445d7ac65aeea2be5010be5429d671164**.

[Repack provenance and complete file inventory](provenance-repack1.json), [repack checksums](SHA256SUMS-repack1.txt), and [repack notes](RELEASE_NOTES-repack1.md) identify the native source, separate web source, and exact packaged README hash. The native executable SHA256 is unchanged: 37ee711af4800c61fe31581cdce480a42ba8abbc1152603a595177ca26484f0d. No native rebuild or new runtime qualification is implied.

The original beta and earlier archives below retain their bytes, provenance, checksum lines, and historical tag. Active download links use the new repack; the existing beta release receives distinct additional assets.

# Original Beta Package (Historical)

[Download HashPad Desktop 0.1.0-beta.1 For Windows x64](https://github.com/SeanShaffer88/HashPad/releases/download/v0.1.0-beta.1/HashPad-Desktop-0.1.0-beta.1-win-x64.zip).

Extract the entire ZIP into a writable folder and run `HashPadDesktop.exe`.
Installed Microsoft Edge WebView2 Runtime is required. Keep the bundled `app`
folder and notices beside the executable. This is an **unsigned beta release**;
see the [desktop guide](../README.md) and [qualification report](../../docs/desktop-beta-verification.md).

The ZIP contains 35 files, including the offline app and license notices. It
excludes user profiles and notes. Its source is commit
[`5a95f0b55ebfd60ca6726c2f2ca8b03c7f581694`](https://github.com/SeanShaffer88/HashPad/commit/5a95f0b55ebfd60ca6726c2f2ca8b03c7f581694).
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
download to its exact source and verification scope. The [GitHub prerelease](https://github.com/SeanShaffer88/HashPad/releases/tag/v0.1.0-beta.1)
provides the ZIP, release notes and release-specific checksums. Binary archives
live only on the Releases page. This folder keeps only checksums and provenance
records. This is not a signed installer.

The previous alpha archive remains available from the
[GitHub Releases page](https://github.com/SeanShaffer88/HashPad/releases) for
historical comparison, with its original [provenance](provenance-alpha.json).
The pre-branding beta candidate and its [provenance](provenance-legacy-url.json)
retain the previous share address for reproducibility. The candidate archive
lives on the [GitHub Releases page](https://github.com/SeanShaffer88/HashPad/releases).
Use the current release ZIP for HashPad-branded links.
Use the beta release for testing the fixes described in the qualification report.
