---
'@your-web-page/yourweb-core': patch
---

The taxonomy collections a group declares in `taxonomies` are now
authoritative even when the relationship-field walk cannot see them. They
still feed cache tags, link/card-grid exclusion and seed status, so a deeply
nested or plugin-added relationship no longer drops the taxonomy from those
surfaces. The cached post-categories reader also tags itself with the feed
group's actual taxonomy collection instead of a fixed slug, so renaming or
replacing categories no longer leaves a stale cache entry.
