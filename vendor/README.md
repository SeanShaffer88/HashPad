# Bundled QR Implementations

No runtime downloads or CDN. Retrieved 2026-12-03 from upstream HTTPS sources.
These are the only third-party runtime scripts; the rest of HashPad is vanilla JS.

| File | Source | License | SHA-256 |
| --- | --- | --- | --- |
| qrcodegen.js | https://www.nayuki.io/res/qr-code-generator-library/qrcodegen.js | MIT, full notice in file | 2511bc17f40a3c41d4a0578995db956b38997334d3d20113a5d4dc5c49c69480 |
| jsQR.js | https://raw.githubusercontent.com/cozmo/jsQR/8e6a036beafa7053dd44b1b76ac578d22b1b3311/dist/jsQR.js | Apache-2.0, full license in jsQR-LICENSE.txt | 3325b0888fa4745c4e6940897d8c4f426fbaae76901fcbfe1871a04e90a51655 |

Encoder is the upstream compiled JavaScript artifact, pinned here by digest.
Decoder is pinned to the upstream commit above. Sources were inspected for network,
DOM execution and dynamic-code entrypoints; validation includes encoder/decoder
round trips. This limited review is not a formal security audit.

To update: retrieve upstream artifact and license explicitly, inspect changes,
record hashes/provenance, rebuild standalone shell and rerun QR and privacy tests.
No automatic updater is included.
