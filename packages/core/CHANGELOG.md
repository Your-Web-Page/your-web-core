# @yourweb/core

## 0.4.1

### Patch Changes

- Add the brand-derived `coreAdmin` helper, cover the default backend assembly
  with a core test, and include package README and changelog files in the packed
  artifact.

## 0.4.0

### Minor Changes

- Core now supplies the standard collections, globals, plugin stack, media
  transforms, scheduled jobs, generated-types location and startup migrations.
  Sites only provide their brand/admin panel, database adapter, content pack and
  MCP copy, or deliberately append their own collections, globals and plugins.
