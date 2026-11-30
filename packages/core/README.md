# @abdulmalik813/yourweb-core

The shared Payload 4 backend for Your Web Page sites.

## Use it

```ts
// payload.config.ts
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mongooseAdapter } from '@payloadcms/db-mongodb';
import { createPayloadConfig, defineSite } from '@abdulmalik813/yourweb-core';
import { requireEnv } from '@abdulmalik813/yourweb-core/lib/http/env';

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

See the repository README for the full release process. MIT.
