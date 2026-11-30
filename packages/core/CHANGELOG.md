# @abdulmalik813/yourweb-core

## 0.7.0

### Minor Changes

- Keep duplicate admin component paths out of the sidebar and add the `useCoreAdminDefaults: false` opt-out for sites that provide their own complete navigation. The moved SeedBanner and SectionsNavVisibility components keep their original router refresh and pathname behavior.

## 0.6.0

### Minor Changes

- Move the shared Payload admin components into the package. Slug, publishing, social OAuth, HTML preview, seed/cache tools and the default sidebar links now resolve from `@abdulmalik813/yourweb-core/payload/components/*`, so a site keeps only its own brand components and configuration. Core also supplies the default View site, cache-clear and section-visibility sidebar entries.

## 0.5.0

### Minor Changes

- Core now supplies the admin auth collection, Canadian timezone choices and live-preview wiring by default. Sites can keep adding Payload features, extend core collections/globals with site fields, append page blocks, pass through any top-level Payload option, run schema plugins before core coverage, register extra collection/global slugs for redirects, search and SEO, and resolve canonical URLs for custom SEO entries. Extension slugs are validated against the assembled config at startup and custom SEO requires a URL resolver.

## 0.4.2

### Patch Changes

- Export `coreAdmin` and the core schema lists from the public entry point, make
  the packaged README example runnable, and centralize the collection lists used
  by redirects, search and SEO.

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
