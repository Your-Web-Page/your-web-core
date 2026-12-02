---
'@your-web-page/yourweb-core': minor
---

Make the core fully site-driven. Core no longer ships a content model: the five built-in groups, the fixed section-key map and the default content routes are gone, and every section, label, slug and landing page comes from the site's `defineSite({ page, groupCollection })` call. A group opts into the dated surfaces (news sitemap and RSS discovery entry) with `feed: true`, and per-entry pages are inferred from the child collection's `slug` or `title` field. Taxonomy cache tags, link targets, admin section navigation, MCP schema copy, section switches, sitemaps and previews are all derived from that declaration.

Core also finds the admin import map under `app` or `src/app`, so sites no longer spell out `admin.importMap.importMapFile`; `SiteDefinition.admin` is optional, and `payload generate:importmap` writes to the discovered file. Macro cache invalidation, sitemap/`llms.txt` readers and the shared page-layout card grid follow the declared groups, so a site without core's content pack still boots and builds its metadata routes.

`DEFAULT_GROUPS`, `DEFAULT_CONTENT_ROUTES`, `SECTION_PAGE_GLOBALS`, `CONTENT_SECTION_KEYS`, `isPostsSectionEnabled`, `LINK_COLLECTIONS` and `LINK_SECTIONS` are removed. `newsSitemapPath` now returns `string | undefined`, the section-visibility sidebar entry is `{ path, clientProps }`, and Settings no longer reads the legacy `postsEnabled` switch.
