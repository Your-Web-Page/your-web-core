# @yourweb/core

The shared Payload 4 backend for Your Web Page sites.

```ts
// payload.config.ts
import { createPayloadConfig, defineSite } from '@yourweb/core';

export default createPayloadConfig(
  defineSite({
    brand: 'Example',
    admin: { user: 'users', importMap: { baseDir: __dirname } },
    db: mongooseAdapter({ url: requireEnv('DATABASE_URI') }),
  }),
);
```

`createPayloadConfig` supplies the standard collections, globals, plugins,
uploads, jobs, generated-types path and startup migrations. Sites add their
admin panel, database adapter, content pack, MCP copy and deliberate overrides.
See the repository README for the full API and release process.

MIT.
