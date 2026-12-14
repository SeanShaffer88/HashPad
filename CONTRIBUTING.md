# Contributing to HashPad

## Start

1. Clone the repository.
2. Run `npm ci --ignore-scripts`.
3. Open `index.html` in a browser to use the app. No build step runs the app.

## Hard rules

- Use vanilla JavaScript and classic scripts. Add no runtime build step.
- Add no runtime CDN or remote font. The app must work offline and from `file://`.
- Keep the vault and wire formats stable. A format change needs a new version field and a reader for the old format.
- Put binary downloads on GitHub Releases only. Keep only checksums and provenance records in the tree.

## Checks

Run the full gate before you open a pull request:

```sh
npm run check
npm test
```

`npm run check` runs lint, the format check, the type check, and the unit tests.
`npm test` builds the clipper and the standalone shell, stages the site, and runs the Playwright suite.

- Lint rules live in `eslint.config.mjs`.
- Format rules live in `.prettierrc.json`. The format check covers the files that follow the shared style. Compact legacy files keep their current style. Do not reformat them in an unrelated change.
- Type checks use JSDoc and `tsc --checkJs` through `jsconfig.json`. The check covers the vault, wire, and split core modules.
- Unit tests live in `tests/unit/` and run with `node:test`.

## Pull requests

- Keep one topic per pull request.
- State what changed and which checks ran.
- Add a test for a behavior change.
- Update the README and the roadmap when user behavior changes.
