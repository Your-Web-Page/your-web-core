---
'@your-web-page/yourweb-core': minor
---

Generate the page and content-group schema from the collection and global configs a site passes to `defineSite`, instead of core owning fixed Pages and section schemas.

- `page` and `groupCollection` accept actual Payload configs; core applies singular-slug contracts and builds Settings, routing, links, SEO, search, redirects, cache plans and seed wiping around them.
- Settings generates one editable group per declaration, with live reserved-route validation.
- Core exports its current five groups as presets so existing sites move without content rewrites.
- Macro-aware fields now validate unknown tokens and stale inline blocks on save, and text/textarea fields get the macro slash picker and hover preview.
