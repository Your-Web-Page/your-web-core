# your-web-core

Shared Payload backend for Your Web Page sites.

`@abdulmalik813/yourweb-core` owns the backend implementation: the Payload config factory,
collections, globals, fields, plugins, access rules, CMS read layer, cache and
revalidation plans, routing model, seed engine, forms, email, media, social
publishing, SEO, schema and security helpers. A site supplies its brand, admin
panel and component paths, database adapter, content pack, MCP copy and any
deliberate additions.

`createPayloadConfig(site)` now supplies the standard backend automatically:

- all content, taxonomy, media and system collections and globals;
- the storage, redirects, search, SEO, form-builder and MCP plugins;
- Sharp media transforms, scheduled publishing and the ignored generated-types
  location;
- the sorted startup migrations and the authenticated seed endpoints when a
  `seedPack` is present;
- SMTP/Nodemailer email unless the site passes a different adapter.

A site can append collections, globals or plugins, or override email, editor,
upload, jobs, types and startup hooks. The current site definition is a useful
reference for the small surface that remains site-owned.

## Entry points

- `@abdulmalik813/yourweb-core` — `createPayloadConfig()` and `defineSite()`.
- `@abdulmalik813/yourweb-core/cache` — CMS cache hooks, tags and revalidation plans.
- `@abdulmalik813/yourweb-core/routing` — configurable section route model.
- `@abdulmalik813/yourweb-core/lib/*` — the backend libraries, including `cms`, `email`,
  `forms`, `http`, `lexical`, `macros`, `maps`, `media`, `posts`, `preview`,
  `schema`, `seo`, `site`, `socials` and `utils`.
- `@abdulmalik813/yourweb-core/lib/http/routes/*` — the Next route handlers for search,
  admin session/document lookup, draft mode, post subscription and sending,
  social OAuth, social publishing, image conversion and cache invalidation.
- `@abdulmalik813/yourweb-core/payload/*` — collections, globals, fields, plugins, endpoints,
  admin route factories and the seed engine.
- `@abdulmalik813/yourweb-core/payload/api` — one catch-all for Payload REST + GraphQL.
- `@abdulmalik813/yourweb-core/payload/rest`, `/graphql`, `/admin` — individual Payload
  handlers and admin page/not-found factories.
- `@abdulmalik813/yourweb-core/payload/components/*` — the shared admin components
  referenced by the core schema; sites can reuse them or override the default
  sidebar entries.
- `@abdulmalik813/yourweb-core/payload-types` — the generated schema types for the default
  backend.

Sites mount one `/api/core/[[...slug]]` binding for custom APIs and one
`(payload)/api/[[...slug]]` binding for Payload. Core owns the standard admin
components under `payload/components/*`; the admin layout, admin CSS, import map
and brand components stay in the site because Next and Payload require app-local
files for server actions, route bindings and the import map — and the stylesheet
and brand assets are the site's visual extension point.

## Development

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

The build is `tsc` to ESM plus declarations in `dist/`. The package exports the
whole tree, so a packed artifact is self-contained.

## Versioning and releases

Every user-visible change needs a changeset:

```bash
pnpm changeset          # choose patch, minor or major
pnpm version-packages   # apply the version and changelog locally
```

`.github/workflows/release.yml` verifies the package, then uses
`changesets/action` to open the version PR and publish the merged release to
GitHub Packages. The package scope is `@abdulmalik813`, matching the repository
owner, and the registry is `npm.pkg.github.com`.

`.github/workflows/publish-package.yml` publishes the current package version on
a manual workflow run or a `v*` tag. It uses the workflow `GITHUB_TOKEN` with
`packages: write`; no personal npm token is stored in the repository. The
published package is
[`@abdulmalik813/yourweb-core`](https://github.com/abdulmalik813/your-web-core/pkgs/npm/yourweb-core). The source repository now lives at [Your-Web-Page/your-web-core](https://github.com/Your-Web-Page/your-web-core).

## Packing

```bash
pnpm build
cd packages/core && pnpm pack
```

A site can install `yourweb-core-<version>.tgz` directly for offline or
vendored builds. To consume the published package, authenticate to GitHub
Packages in the user-level npm config (project-level token interpolation is not
read by pnpm):

```ini
# ~/.npmrc
@abdulmalik813:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Then install it with a token that has `read:packages`:

```bash
NODE_AUTH_TOKEN=... pnpm add @abdulmalik813/yourweb-core@0.7.0
```

In GitHub Actions, `actions/setup-node` with `registry-url:
https://npm.pkg.github.com`, `scope: '@abdulmalik813'` and `NODE_AUTH_TOKEN:
${{ secrets.GITHUB_TOKEN }}` configures the same authentication; grant
`packages: read`. Keep tokens out of the repository.

## CI

`.github/workflows/ci.yml` installs with a frozen lockfile, typechecks, tests and
builds the package on every push to `main` and every pull request.

## License

MIT. See [LICENSE](./LICENSE).
