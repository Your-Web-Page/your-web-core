# @yourweb/core

The shared Payload 4 backend for Your Web Page sites.

## Use it

```ts
// payload.config.ts
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mongooseAdapter } from '@payloadcms/db-mongodb';
import { createPayloadConfig, defineSite } from '@yourweb/core';
import { requireEnv } from '@yourweb/core/lib/http/env';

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
the admin title, default auth collection, timezone choices and live-preview
wiring; sites add their import map, icons, admin components, database adapter,
content pack, MCP copy and deliberate overrides.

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
    plugins: [mySitePlugin()],
    endpoints: [myEndpoint],
    searchCollections: ['press'],
    seoCollections: ['press'],
    redirectCollections: ['press'],
    seoGlobals: ['announcements'],
    onInit: async (payload) => {
      await seedSiteSettings(payload);
    },
  }),
);
```

Core keeps its defaults first and appends your additions, so a custom collection
can use core fields and hooks. `coreAdmin`, `coreCollections`, `coreGlobals` and
`mergeCollectionSlugs` are exported for sites that need to inspect or compose
the defaults. `seedPack`, MCP options, `editor`, `upload`, `jobs`, `typescript`
and `email` can also be supplied when a site genuinely needs a different value.

See the repository README for the full release process. MIT.
