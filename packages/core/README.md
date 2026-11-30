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
uploads, jobs, generated-types path and startup migrations. Sites add their
admin panel, database adapter, content pack, MCP copy and deliberate overrides.

`coreAdmin`, `coreCollections` and `coreGlobals` are exported for sites that
need to inspect or extend the defaults. `SiteDefinition` also accepts extra
`collections`, `globals`, `plugins`, a `seedPack`, and MCP options.

See the repository README for the full release process. MIT.
