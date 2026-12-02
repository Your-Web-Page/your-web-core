---
'@your-web-page/yourweb-core': minor
---

Content taxonomies are now site-owned. Core keeps `macros`, `media`,
`form-uploads`, `users`, the generated `settings` global, `navigation`,
`footer`, its plugin stack, caching, email, media fallbacks and the typed
content read layer, but no longer ships a content collection.
`project-types`, `post-categories`, `testimonial-sources` and
`faq-categories` are declared by the site and passed through
`defineSite.collections`.

Core also stops shipping the generated `payload-types` entry. The seed
builders use structural Lexical node types, so core no longer carries a
schema model for the site's content. `coreTypescript()` now writes Payload's
generated types to `src/payload-types.ts` in the site, which owns, commits
and imports them; the site's code imports that file for its collection
slugs and document shapes.

Core derives taxonomy behavior from the named `relationship` fields each
declared group collection carries: cache tags and affected pages, search index
labels and category resolution, seed wiping and seed status. `SeedTotals`,
`SeedStatus.counts` and `SeedReport` now use the same keys as the site's
totals: the group key for a section and the collection slug for a taxonomy
(for example `projects` and `project-types`), never a camelCase alias. Seed
wiping only touches collections the pack reports in its totals, so a group's
unrelated related collection is left alone.

A group can declare `taxonomy: '<field>'` to name the relationship that
stores its taxonomy. When it does, field order cannot change search labels,
cache tags or seed wiping.
A site without a declared taxonomy no longer fails at startup: the FAQ reader
falls back to `groupTitle`, and the startup FAQ-category migration only runs
when both site collections exist.

Upgrade order: publish this core release first, then update the site's
dependency and regenerate its admin import map.
