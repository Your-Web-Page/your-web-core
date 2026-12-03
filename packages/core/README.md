# @your-web-page/yourweb-core

The shared Payload 4 backend for Your Web Page sites.

## Use it

```ts
// payload.config.ts
import { mongooseAdapter } from '@payloadcms/db-mongodb';
import { createPayloadConfig, defineSite } from '@your-web-page/yourweb-core';
import { requireEnv } from '@your-web-page/yourweb-core/lib/http/env';
// The site owns these schema files.
import { Pages } from './collections/Pages';
import { Services } from './collections/Services';
import { ServicesPage } from './globals/SectionPages';

export default createPayloadConfig(
  defineSite({
    brand: 'Example',
    page: Pages,
    groupCollection: [{ page: ServicesPage, collection: Services, slug: 'services' }],
    admin: { user: 'users' },
    db: mongooseAdapter({ url: requireEnv('DATABASE_URI') }),
  }),
);
```

A group lists the taxonomy collections its entries reference:

```ts
groupCollection: [
  {
    key: 'projects',
    page: ProjectsPage,
    collection: Projects,
    taxonomies: [ProjectTypes],
  },
];
```

Core follows the declared order: singular readers such as search labels and
the post-category reader use the first entry, while cache tags, link exclusion
and seed status cover all of them. Omit the list to treat every named
relationship as a taxonomy, except uploads and shared collections such as
media and users; pass `[]` to declare none. Every declared slug
must be registered in `collections`, or `createPayloadConfig` throws before the
app starts.

`createPayloadConfig` supplies the shared system schema (media, macros, forms,
users, newsletter subscribers, webhooks and delivery history), Navigation,
Footer, the Site tools page, plugins, uploads, jobs, generated-types path and
startup migrations. It also supplies the admin title, default auth collection, timezone
choices, live-preview wiring, the admin import map and the standard admin
components; sites add their icons, brand components, database adapter,
page/content schema, content pack, MCP copy and deliberate overrides. Core finds
`importMap.js` under `app` or `src/app` itself, so no site config points at it.
Link targets are rebased at config time to the declared content collections,
so a link field always points at schema the site actually passed. The page
layout is site-owned: core ships no blocks, no block vocabulary and no layout
rebasing. Core appends its View site, cache-clear and section-visibility
components to the sidebar, and a site can add its own entries around them.

## The site contract

Core owns generation, schema contracts, macros and evaluation, caching,
routing, validation and admin tooling. The site owns configuration: the page
collection it passes, its landing-page/child-collection pairs, and the Settings
values editors change at runtime.

```ts
defineSite({
  page: Pages, // one actual CollectionConfig
  groupCollection: [
    { page: ServicesPage, collection: Services }, // GlobalConfig + CollectionConfig
    { page: FaqsPage, collection: Faqs },
  ],
  // ...existing brand, admin, db, seedPack, mcp
})
```

- `page` is the site's page collection. Core applies the singular-slug
  contract: exactly one segment per document, no `/`, empty segments or nested
  paths; the slug is required, unique and indexed. The admin keeps the existing
  lock/unlock auto-generation control, and reserved-route validation names the
  actual passed collection rather than a hardcoded `pages`.
- `groupCollection` is repeatable. Each pair is an actual landing-page global
  and its child collection. Core applies the same singular slug contract to the
  child, wires the landing global's live preview, cache hooks and access, and
  registers both in routing, navigation, footer, sitemap, feeds, search, SEO,
  redirects and link targets.
- Mark exactly one group `feed: true` to drive the dated surfaces: the news
  sitemap and the RSS discovery entry. A child collection with a `slug` field
  (or a `title`, which receives the required slug) renders one page per entry;
  a root-only child renders its entries on the landing page.
- Settings generates one group per declaration with `enabled`, `label`,
  `singularLabel`, `pluralLabel` and `slug`. The slug is validated against
  reserved routes and the other groups using the live Settings document, so a
  rename claims its new path and frees the old one immediately.
- Core does not ship Pages, content collections or section landing-page
  schemas. A site defines those files itself and passes the actual configs; core
  only applies contracts, generates Settings and wires the rest of the backend
  around them. Both `page` and `groupCollection` are required.
- `linkField` defaults are generated from the declared page and groups; a
  config pass rewrites shared link fields in core globals and presets so
  relationship options cannot point at a schema the site did not pass.
- Macros are core-owned. `macroField` is the single interceptor: rich text gets
  the macro editor and inline macro block, text/textarea get an insert-macro
  select and a resolved preview toggle beside the label, and every marked field
  is validated on save. Unknown
  `{{macros-key}}` tokens and stale inline macro blocks block the write. Stored
  values remain tokens/blocks; public reads resolve them.

### Add Payload features to a site

A site is not limited to the core schema. Add collections, globals, plugins,
endpoints and startup work through the same definition, and tell the core
plugins when a new collection needs search, SEO or redirect support:

```ts
export default createPayloadConfig(
  defineSite({
    brand: 'Example',
    page: Pages,
    groupCollection: [{ page: ServicesPage, collection: Services, slug: 'services' }],
    admin: {
      components: { graphics: { Logo: '@/admin/Logo#Logo' } },
    },
    db: mongooseAdapter({ url: requireEnv('DATABASE_URI') }),
    collections: [Press],
    globals: [Announcements],
    blocks: [SiteBanner],
    schemaPlugins: [mySchemaPlugin()],
    plugins: [mySitePlugin()],
    endpoints: [myEndpoint],
    payloadConfig: { defaultDepth: 3 },
    searchCollections: ['press'],
    seoCollections: ['press'],
    redirectCollections: ['press'],
    seoGlobals: ['announcements'],
    resolveSeoURL: ({ origin, collectionSlug, doc }) =>
      collectionSlug === 'press' ? `${origin}/press/${doc?.slug}` : undefined,
    extendCollections: (collections) =>
      collections.map((collection) =>
        collection.slug === 'pages'
          ? {
              ...collection,
              fields: [...collection.fields, { name: 'siteNote', type: 'text' }],
            }
          : collection,
      ),
    onInit: async (payload) => {
      await seedSiteSettings(payload);
    },
  }),
);
```

### Email

Core owns form-notification transport through `defaultToEmail`; the site owns
the branded shell and templates it renders. `timeZone` is shared by post
publication labels, RSS dates, structured data and form-email timestamps. The
core admin default remains UTC.

### Audience, operations and integrations

Core also ships the non-content plumbing every site would otherwise repeat:

Every new entry point lives on one admin-only **Site tools** global under the
existing **Site** group. The newsletter, webhook and delivery collections are
routable by URL but hidden from the sidebar, and core adds no custom sidebar
links for these features. Opening **Site tools** gives editors the inbox,
subscriber list, webhook destinations, delivery log, announcement settings,
health check and both CSV downloads without changing their existing navigation.
The pre-existing Form Submissions collection keeps its own sidebar entry; the
dashboard links to the same inbox.

Version 0.33.0 removed the `coreAdminComponents.exportSubmissions` sidebar
component and its `afterNavLinks` entry. A site that appended that component
itself should remove the entry; the same downloads are linked from **Site
tools** and remain available at `/api/core/forms/export` and
`/api/core/newsletter/export`.

- **Newsletter double opt-in.** The `newsletter-subscribers` collection is
  admin-only. `POST /api/core/newsletter/subscribe` records consent and sends a
  branded confirmation email; `GET /api/core/newsletter/confirm` shows an
  explicit confirmation form and its `POST` completes the opt-in, so email
  scanners cannot consent on the visitor's behalf; `GET|POST
  /api/core/newsletter/unsubscribe` is an RFC 8058 one-click unsubscribe. Tokens
  are HMAC-signed with `PAYLOAD_SECRET`, expire after seven days, and identify
  the address rather than a database id. Signed-in admins can download confirmed
  addresses from `/api/core/newsletter/export`.
- **Form-submission inbox.** The form builder gains `status` (`new`, `read`,
  `replied`, `archived`), internal `adminNotes` and an automatic `handledAt`.
  Signed-in admins can download a CSV from `/api/core/forms/export`; the export
  is same-origin only and replaces uploaded-file paths with placeholders.
- **Signed content webhooks.** Add destinations in the admin and set
  `WEBHOOK_SECRET`. Content and Settings changes create a delivery row and queue
  a retrying job. Requests are `POST`ed as raw JSON with
  `X-YourWeb-Signature: sha256=<hex>`, `X-YourWeb-Event` and
  `X-YourWeb-Delivery`; only public HTTPS destinations are accepted and
  redirects are never followed. The destination hostname is resolved again at
  delivery time and private or loopback answers are refused. Draft-only edits
  are not sent. Settings, group landing pages, Navigation and Footer emit by
  default; add a site global to `webhookGlobals` in `defineSite` to include it.
- **Public health.** `GET /api/core/health` returns `200` when the database
  answers and `503` when it does not. The report contains only status, package
  version, uptime, latency and whether optional storage, email, live social
  publishing and webhook signing are configured. Healthy reports are cached for
  30 seconds; failures are not.
- **Announcement bar.** Settings has a scheduled, tone-selectable announcement
  with an optional link and a dismissible flag. The site reads it from
  `settings.announcement` and decides how to render it. `announcementIsLive` and
  `nextAnnouncementBoundary` are exported for sites whose pages are cached; the
  browser must re-evaluate the schedule because a cached page cannot know when
  it will be viewed.

### Add site-owned collections without repeating the boilerplate

See [docs/site-collections.md](../../docs/site-collections.md) for the full API,
all definition options, validation rules, the read layer, and a complete
site-side integration recipe.

Use `siteCollections` for a new public content group such as Locations,
Galleries or Press. Core generates the Payload collection with public-read /
admin-write access, its own admin group, shared title/summary/image/body/slug
fields, automatic slugs, SEO fields, redirect tracking and a reserved Pages
path. Supplying `path` also gives the collection a canonical
`/{path}/{slug}` SEO URL.

```ts
defineSite({
  // ...
  siteCollections: [
    {
      slug: 'galleries',
      label: 'Galleries',
      singularLabel: 'Gallery',
      path: '/galleries',
      fields: [
        { name: 'summary', type: 'textarea', required: true },
        { name: 'gallery', type: 'array', fields: [{ name: 'image', type: 'upload', relationTo: 'media' }] },
      ],
    },
  ],
})
```

The `entry` default supplies title, summary, image, body, slug and sort order;
`defaults: 'minimal'` supplies only title and slug. A field with the same name
replaces the default, so a site can make `summary` required or use a different
field type. `createSiteCollection` is exported for sites that need the
collection config outside the `siteCollections` registration path, and
`siteCollectionSeoUrl` / `siteCollectionUsesSeo` are exported for custom
resolvers and tests.

Read a generated collection through
`@your-web-page/yourweb-core/lib/cms/site-collections`:

```ts
const docs = await getSiteCollectionDocuments({
  collection: 'galleries',
  pagination: false,
  sort: 'sortOrder',
});
const gallery = await getSiteCollectionDocument('galleries', slug);
```

The helper owns the Payload client, access-checked read, macro resolution and
the collection-slug type boundary. Site code still maps documents to its own
view models.

Routes and public components remain site-owned because they carry the site's
design. Register a new definition, add its read module and route files, and it
is immediately available in the admin alongside core content. A definition's
`path` is a contract: the site's route folder and sitemap must use the same
path. `assertValidSiteCollections` rejects duplicate slugs or public path roots
at startup, and Pages saved after registration cannot shadow those paths.

`extendCollections` and `extendGlobals` run after core and site additions, so a
site can add a field to Pages, Posts or Settings without copying the whole
definition. `blocks` appends site blocks to the page and section landing-page
layout. `payloadConfig` is the typed pass-through for top-level Payload options
such as `localization`, `i18n`, `defaultDepth` and `maxDepth`; explicit site
definition fields win where they overlap. Use `schemaPlugins` for a plugin that
adds a collection or global before core's search/SEO/redirect plugins run; use
`plugins` for later transformations. `resolveSeoURL` is required when a site
registers a custom SEO collection or global that does not use one of core's
public routes. Extension slugs are checked against the fully assembled schema at
boot; a typo throws instead of silently indexing nothing.

Core keeps its defaults first and appends your additions, so a custom collection
can use core fields and hooks. `coreAdmin`, `coreAdminComponents`,
`coreAdminComponentDefaults`, `coreCollections`, `coreGlobals`,
`mergeCollectionSlugs`, `SiteAdminConfig`, `CorePluginExtensions` and
`SeoUrlResolver` are exported from the package root. `seedPack`, MCP options,
`editor`, `upload`, `jobs`, `typescript` and `email` can also be supplied when a
site genuinely needs a different value.

A site can add its own admin components around core's defaults. Set the
`useCoreAdminDefaults` option to `false` when it provides a complete custom
sidebar and does not want the shared View site, cache-clear or
section-visibility links. Duplicate component paths are rendered once.

Reusable field generators such as `linkField` accept the site's own collection
and section choices. See [docs/site-fields.md](../../docs/site-fields.md).

See the repository README for the full release process. MIT.
