# your-web-core

Shared Payload backend for Your Web Page sites.

`@yourweb/core` owns the backend implementation: the Payload config factory,
collections, globals, fields, plugins, access rules, CMS read layer, cache and
revalidation plans, routing model, seed engine and content pack, forms, email,
media, social publishing, SEO, schema and security helpers. A site supplies
brand values, its admin panel and component paths, adapters, environment and
any deliberate overrides.

## Entry points

- `@yourweb/core` — `createPayloadConfig()` and `defineSite()`.
- `@yourweb/core/cache` — CMS cache hooks, tags and revalidation plans.
- `@yourweb/core/routing` — configurable section route model.
- `@yourweb/core/lib/*` — the backend libraries, including `cms`, `email`,
  `forms`, `http`, `lexical`, `macros`, `maps`, `media`, `posts`, `preview`,
  `schema`, `seo`, `site`, `socials` and `utils`.
- `@yourweb/core/lib/http/routes/*` — the Next route handlers for search,
  admin session/document lookup, draft mode, post subscription and sending,
  social OAuth, social publishing, image conversion and cache invalidation.
- `@yourweb/core/payload/*` — collections, globals, fields, plugins, endpoints,
  admin route factories and the seed engine.
- `@yourweb/core/payload/api` — one catch-all for Payload REST + GraphQL.
- `@yourweb/core/payload/rest`, `/graphql`, `/admin` — individual Payload
  handlers and admin page/not-found factories.
- `@yourweb/core/payload-types` — the generated schema types for the default
  backend.

Sites mount one `/api/core/[[...slug]]` binding for custom APIs and one
`(payload)/api/[[...slug]]` binding for Payload. The admin layout, admin CSS and
site-specific admin components stay in the site because Next and Payload require
app-local files for server actions, route bindings and the import map — and the
stylesheet is a site extension point.

## Development

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

The build is `tsc` to ESM plus declarations in `dist/`. The package exports the
whole tree, so a packed artifact is self-contained.

## Packing

```bash
pnpm build
cd packages/core && pnpm pack
```

A site can install `yourweb-core-<version>.tgz` directly. Registry publishing is
not configured yet: GitHub Packages requires the package scope to match the
repository owner, so `@yourweb/core` cannot publish under `abdulmalik813`.
Publish from an org named `yourweb`, rename the scope, or use npm with a token.

## CI

`.github/workflows/ci.yml` installs with a frozen lockfile, typechecks, tests and
builds the package on every push to `main` and every pull request.

## License

MIT. See [LICENSE](./LICENSE).
