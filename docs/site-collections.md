# Site collections

For social and email destinations, see
[publishing-policy.md](./publishing-policy.md). Every generated collection gets
entry-level publishing overrides, and group defaults live on the definition.

Site collections are core's reusable foundation for public content groups that
are not one of the five fixed sections (Services, Projects, Posts,
Testimonials, FAQs). A site declares one definition and core generates the
Payload collection, access rules, common fields, slugs, SEO fields, redirect
tracking, and route reservation. The site still owns its public routes and
presentation.

This guide documents the API and the complete integration contract.

## Quick start

```ts
import { defineSite } from '@your-web-page/yourweb-core';

export default defineSite({
  brand: 'Example',
  // ...
  siteCollections: [
    {
      slug: 'galleries',
      path: '/galleries',
      label: 'Galleries',
      singularLabel: 'Gallery',
      fields: [
        { name: 'summary', type: 'textarea', required: true },
        {
          name: 'images',
          type: 'array',
          fields: [{ name: 'image', type: 'upload', relationTo: 'media' }],
        },
      ],
    },
  ],
});
```

`createPayloadConfig` turns each definition into a normal Payload
`CollectionConfig`. The collection appears in the admin immediately; no
separate collection file is needed.

## `SiteCollectionDefinition`

| Field | Required | Default | Purpose |
| --- | --- | --- | --- |
| `slug` | yes | — | Payload collection slug, e.g. `galleries`. Must be unique. |
| `label` | yes | — | Plural admin label, e.g. `Galleries`. |
| `singularLabel` | no | `label` | Singular admin label, e.g. `Gallery`. |
| `group` | no | `label` | Admin sidebar group. |
| `path` | no | — | Public index path, e.g. `/galleries`. Enables canonical URLs, SEO and redirects. |
| `defaults` | no | `'entry'` | `'entry'` or `'minimal'` field set. |
| `fields` | no | `[]` | Domain fields. A field name matching a default replaces it. |
| `slugSource` | no | `'title'` | Source field for automatic slug generation. |
| `access` | no | public read, admin write | Full Payload access override. |
| `admin` | no | group / title / columns | Admin options merged over core's defaults. |
| `hooks` | no | — | Extra hooks; the slug hook runs first in `beforeValidate`. |
| `versions` | no | — | Payload versions config for drafts. |
| `timestamps` | no | `true` | Adds `createdAt` / `updatedAt`. |
| `seo` | no | `true` when `path` exists | Set `false` to keep it out of the SEO plugin. |
| `redirects` | no | `true` when `path` exists | Set `false` to keep it out of redirect tracking. |
| `publishing` | no | all placements off | Group defaults for social/email placements. See [publishing-policy.md](./publishing-policy.md). |

### Default field sets

`entry` supplies, in this order:

1. `title` — required text
2. `summary` — textarea, shown on the collection index
3. `image` — upload to `media`
4. `body` — macro-aware rich text
5. `sortOrder` — number in the sidebar
6. site-supplied fields, with the same-named defaults removed
7. `publishing` — the shared composer/admin panel for this collection
8. `publishingOverrides` — entry-level placement overrides, unless the site supplied its own `publishingOverrides` field
9. hidden provider status fields (`facebookPublishedAt`, `linkedinPostId`, …)
10. `slug` — automatic slug, unless the site supplied its own `slug` field

`minimal` supplies only `title`, the site's fields, the composer, `publishingOverrides`,
the provider status fields, and `slug`.

Because supplied fields are appended after the remaining defaults, a custom
`summary` replaces the default in place conceptually but appears with the
supplied fields. Use `admin.position` or a custom `slug` field if field order
matters.

### Automatic behavior

`createSiteCollection` always:

- sets `labels.singular` / `labels.plural`;
- sets `admin.useAsTitle` to `title` and `defaultColumns` to
  `title`, `slug`, `updatedAt`;
- applies `publicReadAdminWrite` unless the definition supplies `access`;
- adds a `beforeValidate` slug hook from `slugSource` unless the site supplied
  its own `slug` field;
- preserves site hooks, running the slug hook before site `beforeValidate`
  hooks;
- adds the shared `slugField` unless the site supplied its own `slug` field;
- registers the definition with the runtime publishing registry, so
  `/api/core/publishing/preview` and `/api/core/socials/publish` accept it.

With `path`, `createPayloadConfig` also:

- registers the path's first segment as owned by the collection;
- appends the collection to the SEO plugin's `seoCollections`;
- appends the collection to redirect tracking;
- installs a canonical `{origin}{path}/{slug}` resolver unless the site's own
  `resolveSeoURL` already returns a URL.

## Validation and route reservation

`assertValidSiteCollections` runs during config creation and rejects:

- an empty collection slug;
- a slug that collides with any core or site collection;
- an empty public path;
- a public path root reserved by a core route (`admin`, `api`, `preview`,
  `projects`, `sitemapxml`, `_next`, etc.);
- two site collections sharing the same path root. `/press` and
  `/press/archive` cannot both be owned, because the public detail route is
  `/{path}/{slug}`.

The same path roots are then reserved for Pages: `validatePageSlug` rejects
`galleries` and `galleries/anything`, and `validateSectionSlug` rejects a
Settings section slug that would collide. A Page saved before the collection
was added is not rewritten; `coreOnInit` logs a warning listing shadowed Pages
so an editor can rename them.

## Read layer

Import from the package subpath:

```ts
import {
  getSiteCollectionDocuments,
  getSiteCollectionDocument,
} from '@your-web-page/yourweb-core/lib/cms/site-collections';
```

### `getSiteCollectionDocuments<T>(options)`

| Option | Default | Notes |
| --- | --- | --- |
| `collection` | required | Site collection slug. |
| `depth` | `1` | Payload relationship depth. |
| `limit` | Payload default | Page size. |
| `pagination` | Payload default | Set `false` for all documents. |
| `sort` | — | Payload sort, e.g. `sortOrder`. |
| `where` | — | Payload `Where` filter. |

It calls `payload.find` with `overrideAccess: false`, resolves CMS macros in the
returned documents, and returns `result.docs`. The generic `T` is only a
display-shape assertion; map documents in site code rather than passing raw
Payload objects to components.

### `getSiteCollectionDocument<T>(collection, slug)`

Queries `slug: { equals: slug }`, limit `1`, and returns the first document or
`undefined`. The same macro resolution and access rules apply.

The read helper does **not** add a cache tag. Use a dynamic route, or add site
caching and invalidate it on writes.

## Complete site integration

The site owns four things: the definition, the read mapping, the routes, and
sitemap/navigation entries.

### 1. Define

Keep definitions in the site repository, for example
`src/lib/site-collections.ts`:

```ts
import type { SiteCollectionDefinition } from '@your-web-page/yourweb-core';

export const PRESS = {
  slug: 'press',
  path: '/press',
  label: 'Press',
  singularLabel: 'Press item',
  fields: [
    { name: 'outlet', type: 'text', required: true },
    { name: 'publishedOn', type: 'date' },
  ],
} satisfies SiteCollectionDefinition;
```

### 2. Register

```ts
// src/payload.config.ts
import { PRESS } from '@/lib/site-collections';

export default createPayloadConfig(
  defineSite({
    // ...
    siteCollections: [PRESS],
  }),
);
```

Do not also pass the generated collection through `collections`; that would
create a duplicate slug and fail validation.

### 3. Read and map

```ts
import { cache } from 'react';
import {
  getSiteCollectionDocument,
  getSiteCollectionDocuments,
} from '@your-web-page/yourweb-core/lib/cms/site-collections';

export interface PressItem {
  id: string;
  title: string;
  slug: string;
  outlet: string;
}

function toPressItem(doc: any): PressItem {
  return {
    id: String(doc.id),
    title: String(doc.title ?? ''),
    slug: String(doc.slug ?? ''),
    outlet: String(doc.outlet ?? ''),
  };
}

export const getPressItems = cache(async () => {
  const docs = await getSiteCollectionDocuments({
    collection: 'press',
    pagination: false,
    sort: 'sortOrder',
  });
  return docs.map(toPressItem);
});

export const getPressItem = cache(async (slug: string) => {
  const doc = await getSiteCollectionDocument('press', slug);
  return doc ? toPressItem(doc) : undefined;
});
```

### 4. Add routes

Create the route folder that matches `path`:

- `src/app/(frontend)/press/page.tsx` — index.
- `src/app/(frontend)/press/[slug]/page.tsx` — detail.

The detail route should call `notFound()` for an unknown slug. Use
`dynamic = 'force-dynamic'` for editor-managed content unless the site has a
cache-invalidation strategy. Use the document's SEO fields (`meta.title`,
`meta.description`, `meta.image`) when present; do not require them.

### 5. Sitemap and navigation

Add the index and detail URLs to the site's `/sitemap.xml` implementation, and
optionally to its HTML sitemap. Add Navigation/Footer entries in the admin.
Core does not know the site's visual sitemap, header, footer, or route helpers.

## What is not automatic

- Public route components or a route folder.
- Sitemap, HTML sitemap, RSS, or search indexing.
- Navigation or footer links.
- A Settings → Sections toggle or a section landing-page global.
- Cache tags / invalidation for the generated collection.
- Bulk content creation or fixtures.
- An admin UI that creates new collections at runtime.

Those are deliberate product decisions, not missing wiring. For a single
collection, a site-owned dynamic route is smaller and clearer than expanding
core's five-section model.

## Using `createSiteCollection` directly

Sites that need the config outside the `siteCollections` registration path can
call the factory themselves and put the result in `collections`:

```ts
import { createSiteCollection } from '@your-web-page/yourweb-core';

const Press = createSiteCollection({
  slug: 'press',
  label: 'Press',
  path: '/press',
});
```

This generates the schema but does **not** register the path for Pages
validation, the SEO plugin, redirects, or the canonical resolver. Those are
wired by `siteCollections` during `createPayloadConfig`. Prefer
`siteCollections`; use the factory directly only for advanced composition.

## Migration from a hand-written collection

1. Move the collection's shared fields into a `SiteCollectionDefinition`.
2. Remove the hand-written `CollectionConfig` from `collections`.
3. Register the definition under `siteCollections`.
4. Keep the existing collection slug so stored documents remain valid.
5. Keep the same public `path` and route folder.
6. Compare the generated config with the old one; add anything the site
   genuinely needs through `fields`, `access`, `admin`, or `hooks`.
7. Run the core tests and the site's typecheck/build.

## Verification

Core:

```bash
pnpm --filter @your-web-page/yourweb-core typecheck
pnpm --filter @your-web-page/yourweb-core test
pnpm --filter @your-web-page/yourweb-core build
```

Site:

```bash
./node_modules/.bin/tsc --noEmit
./node_modules/.bin/tsx --import ./test/setup.ts --test test/*.test.ts
./node_modules/.bin/eslint .
./node_modules/.bin/next build
```

Then request the collection index, a valid detail, a missing detail (404), and
`/sitemap.xml`; confirm the admin group and fields.

## Current implementation

- Factory and definition: `packages/core/src/payload/site-collections.ts`
- Path registry: `packages/core/src/payload/site-collection-paths.ts`
- Config integration: `packages/core/src/config.ts`
- Read layer: `packages/core/src/lib/cms/site-collections.ts`
- Tests: `packages/core/test/site-collections.test.ts`,
  `packages/core/test/config.test.ts`
- Changeset: `.changeset/site-collections.md`
