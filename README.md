# your-web-core

Shared core code for Your Web Page projects.

This repository is the home for code used by more than one of the Your Web Page
sites, such as shared components, helpers and configuration.

## Status

Scaffold only: there is no application, build step or release process yet.

## Structure

- `README.md` — what this repository is for.
- `package.json` — package metadata, marked `private` so it is never published to npm.
- `.gitignore` — Node.js and editor ignore rules.
- `LICENSE` — MIT.

## Using it from another project

Nothing is consumed yet. When shared code lands here, add it under `src/` and
point the consuming projects at this package.

## License

MIT. See [LICENSE](./LICENSE).
