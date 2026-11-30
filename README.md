# your-web-core

Shared Payload backend for Your Web Page sites.

## Packages

- `@yourweb/core` — `createPayloadConfig()` and `defineSite()`.
- `@yourweb/core/cache` — CMS cache hooks, tags and revalidation plans.
- `@yourweb/core/routing` — configurable section route model.
- `@yourweb/core/payload/rest` — generic Payload REST route handlers.
- `@yourweb/core/payload/graphql` — generic Payload GraphQL handlers.
- `@yourweb/core/payload/admin` — generic admin page and metadata factories. The admin layout stays in the site because Payload's `serverFunction` must be a server action compiled in the app.

Sites keep only thin files under `app/(payload)` that bind their config and
generated import map to these factories.

## Development

```bash
pnpm install
pnpm typecheck
pnpm test
```

## Using it from a site

Until the package is published, a site can link the workspace package:

```json
"@yourweb/core": "file:../your-web-core/packages/core"
```

with `dependenciesMeta.injected: true` so the package is copied into the site's
store and resolves `next`, `payload` and React from the site (one module
instance, not a duplicate).

Injected dependencies are copied at install time. After changing core, refresh
the site with:

```bash
pnpm install --force
```

## Building and packing

`pnpm build` compiles the package to ESM plus `.d.ts` files in `dist/`. The
package exports only `dist/`, so a packed artifact is self-contained:

```bash
pnpm build
cd packages/core && pnpm pack
```

A site can install the resulting `yourweb-core-<version>.tgz` directly. The
published-registry step is not configured yet: GitHub Packages requires the
package scope to match the repository owner, so `@yourweb/core` cannot publish
under `abdulmalik813`. Publish from an org named `yourweb`, rename the scope, or
use npm with a token.

## CI

`.github/workflows/ci.yml` installs with a frozen lockfile, typechecks, tests
and builds the package on every push to `main` and every pull request.

## License

MIT. See [LICENSE](./LICENSE).
