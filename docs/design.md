# HashPad Design Contract

The user supplied the HashPad HTML prototype on December 3, 2026. It establishes the visual direction: an uninterrupted monospace canvas, a small top-right Tools handle, a collapsed right utility drawer, and Crimson, Gruvbox, and Paper palettes. The supplied prototype is a design reference; its implementation is not evidence of verified behavior.

## Screen and Interaction

- Use a native `textarea#editor` for editing and a separate `#viewer` for read-only rendering. Keep the document as the primary surface. Open the 310px utility drawer with Tools or Ctrl/Cmd+Backslash. Keep it collapsed initially.
- Group drawer actions as Share & Copy, Theme Preset, Blueprint Templates, and Quick Transforms. Retain text and HTML exports.
- Use the exact user-supplied Crimson, Gruvbox, and Paper palette tokens, flat surfaces, modest corner radii, and compact spacing. Crimson is the default. Preserve readable text and visible focus in every palette.
- Prompt, Link Bundle, and Spec/Audit templates append content without replacing existing notes. Prompt sections cover Goal, Context, Constraints, and Output Format.
- Copy Clean Text / Prompt copies document text without rendered HTML or application controls. Preserve internal code and JSON whitespace.
- Show a Read-Only View banner and Clone & Edit action for view links. Hide document mutation tools in view mode. A view link prevents accidental editing; it does not provide access control or encryption.
- Quick Transforms operate on the whole pad: Trim Lines, Sort Lines, Dedupe, JSON Format, JSON Minify, JSON Escape, JSON Unescape, and Regex Escape. Invalid input leaves text unchanged. Clear Pad requires confirmation. Make transformations undoable.
- Update the page title live from a first line beginning with `# `. Display total URL character count: fewer than 2,000 is green; 2,000 through 6,000 inclusive is amber; more than 6,000 is crimson. These colors indicate portability guidance, not a guaranteed browser or transport limit.

### Exact Theme Tokens

| Token | Crimson | Gruvbox | Paper |
| --- | --- | --- | --- |
| Background | `#141417` | `#1d2021` | `#faf9f6` |
| Surface | `#1c1c21` | `#282828` | `#f0eee9` |
| Surface Hover | `#25252c` | `#3c3836` | `#e5e2db` |
| Border | `#2e2e38` | `#504945` | `#d6d2c9` |
| Text | `#ececf1` | `#ebdbb2` | `#1c1b18` |
| Muted Text | `#8e8e9e` | `#a89984` | `#6e6a61` |
| Accent | `#dc2626` | `#fb4934` | `#b91c1c` |
| Accent Hover | `#ef4444` | `#cc241d` | `#991b1b` |
| Accent Soft | `rgba(220, 38, 38, 0.14)` | `rgba(251, 73, 52, 0.15)` | `rgba(185, 28, 28, 0.1)` |

## Responsive and Accessible Behavior

- At narrow widths, overlay the drawer rather than squeezing the document. Bound its width to the viewport. The read-only banner wraps without overlapping Tools.
- Verify widths of 320px, 768px, 1024px, and 1440px. Permit vertical scrolling within the document and drawer; avoid horizontal page overflow.
- Use native buttons, named document input, labeled sections, visible focus, and a live status region. Expose drawer state through aria-expanded and aria-controls.
- Remove collapsed drawer controls from keyboard navigation. Escape closes the drawer and returns focus to Tools. Honor reduced motion.

## Data and Compatibility

- The primary format is UTF-8 JSON `{v:1,mode,theme,text}`, compressed with `deflate-raw` and encoded as unpadded URL-safe base64 in the URL fragment. Mode is `edit` or `view`; theme is `crimson`, `gruvbox`, or `paper`; text is a string. Use JSON as a document envelope only when its complete schema is valid.
- Import existing raw-deflate/base64url links containing text and optional NUL-separated inline style. Legacy styles require a separate safe import boundary; never interpret their values as code or override the primary envelope schema.
- Successfully decompressed content that is not a valid envelope remains literal document text, including arbitrary JSON notes. When decompression fails, use URI-decoded raw fragment text as a graceful fallback. Malformed URI escapes must not crash loading; preserve the raw fragment when decoding fails.
- Keep text and presentation in the URL fragment. Use vanilla JavaScript with zero runtime dependencies, no server storage, external services, or tracking. Treat content as literal text, with safe DOM-created HTTP(S) links. Never evaluate snippets, regex input, or JSON.
- Capture immutable state before asynchronous compression. Ignore stale saves and loads. Share actions encode the current document snapshot, including immediate edits before debounce.
- Keep parsing/transformation helpers independent of DOM integration. Test through their public interfaces and browser interactions.
- Use classic scripts so the application can open directly from disk without a build step. Guard service-worker registration by supported HTTP(S) context; `file:` operation does not support service workers and must remain usable without one.
- Retain the installable PWA manifest and cache-first service worker. Cache every runtime asset relative to the deployment path, including project subpaths. Restrict cache deletion to this application's cache namespace. Offline PWA operation and direct disk operation are separate verification gates.

## Verification Gates

1. Primary JSON envelope, unpadded base64url, legacy text/style import, Unicode, theme, mode, arbitrary JSON notes, and malformed-fragment fallback tests.
2. Deterministic transformations, invalid-input preservation, and undo.
3. Fresh edit/view share links, clipboard errors, clone, reload, Back, and asynchronous save/load ordering.
4. View mode resists typing, paste, undo, redo, and hidden mutation actions.
5. Literal HTML and unsafe URL schemes remain inert. New windows use opener isolation.
6. Real isolated-browser review of exact themes, native textarea/separate viewer, live title, URL budget boundaries, drawer keyboard behavior, responsive layout, exports, console, direct disk use, and project-path offline PWA caching.
7. Independent final diff/artifact review before sign-off.

The self-contained review mockup is the exact user-supplied HTML. Its known functional omissions are addressed by this contract; it is not the shipping implementation.
