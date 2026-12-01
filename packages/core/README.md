# @your-web-page/yourweb-core

The shared Payload 4 backend for Your Web Page sites.

## Use it

```ts
// payload.config.ts
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mongooseAdapter } from '@payloadcms/db-mongodb';
import { createPayloadConfig, defineSite } from '@your-web-page/yourweb-core';
import { requireEnv } from '@your-web-page/yourweb-core/lib/http/env';

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default createPayloadConfig(
  defineSite({
    brand: 'Example',
    admin: {
      user: 'users',
      importMap: { baseDir: dirname },
    },
    db: mongooseAdapter({ url: requireEnv('DATABASE_URI') }),
  }),
);
```

`createPayloadConfig` supplies the standard collections, globals, plugins,
uploads, jobs, generated-types path and startup migrations. It also supplies
the admin title, default auth collection, timezone choices, live-preview wiring
and the standard admin components; sites add their import map, icons,
brand components, database adapter, content pack, MCP copy and deliberate
overrides. Core appends its View site, cache-clear and section-visibility
components to the sidebar, and a site can add its own entries around them.

## Add Payload features to a site

A site is not limited to the core schema. Add collections, globals, plugins,
endpoints and startup work through the same definition, and tell the core
plugins when a new collection needs search, SEO or redirect support:

```ts
export default createPayloadConfig(
  defineSite({
    brand: 'Example',
    admin: {
      importMap: { baseDir: dirname },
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

### Own the email design in the site

Core has no email layout, palette, tagline or fallback template. It owns the
transport and subscriber mechanics; the site owns every rendered email.

```ts
import { createPayloadConfig, defineSite } from '@your-web-page/yourweb-core';
import { renderPostEmail } from '@/content/email/post-email';

defineSite({
  // ...
  timeZone: 'America/Halifax',
  defaultToEmail: '{{macros-email}}',
  emailRenderer: renderPostEmail,
});
```

`emailRenderer` receives the Post, Settings, base URL, macros and the editable
subscriber template, and returns a function that renders the complete HTML for
one unsubscribe URL. Core's `PostMailer` pages subscribers, sends through the
configured adapter and adds `List-Unsubscribe` headers; it never injects its own
markup. A missing renderer throws instead of sending an unstyled email.

A site that adds `enabled`, `title`, `fromName` and `fromEmail` to its Email
group also gets those honoured: `title` is a Handlebars subject template with
`{{title}}`, `{{excerpt}}` and `{{publishDate}}`, `fromName`/`fromEmail` build
the From header, and `enabled: false` refuses delivery. Core still has no email
schema of its own; it reads the site's optional shape structurally.

`timeZone` is shared by post publication labels, RSS dates, structured data and
form-email timestamps. The core admin default remains UTC.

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
`defaults: 'minimal'` supplies only title and slug. Every generated collection
also gets a `publishingOverrides` field for per-entry overrides; set
`publishing.placements` on the definition for the group defaults. See
[docs/publishing-policy.md](../../docs/publishing-policy.md) for the placement
catalog, Handlebars copy and image fallback chain. A field with the same name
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
