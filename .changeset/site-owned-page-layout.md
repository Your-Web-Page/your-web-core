---
'@your-web-page/yourweb-core': minor
---

The page layout is now site-owned. Core no longer ships the hero, content, CTA,
card-grid and other page blocks, the page field vocabulary, the config-time
card-grid rebasing, block-specific seed link normalization, the hero-based SEO
description fallback, or page-layout-based cache lookups. Sites keep their own
layout field and pass it through `page`, exactly like the rest of their schema.
Seeded link normalization now upgrades any structured link in any page field,
global or Lexical tree, and link targets and cache invalidation derive from the
declared groups, so a site can add, rename or replace blocks without a core
change. Seed verification also no longer requires a field named `layout`;
sites verify their own seeded content through the pack's `verify`.

Settings text and textarea fields are all macro-aware (except the structural
section slug and canonical domain), so every editable value accepts macros.
