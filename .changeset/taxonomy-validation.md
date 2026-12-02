---
'@your-web-page/yourweb-core': patch
---

Reject a group's `taxonomies` entry at config build when the declared
collection is not registered, instead of failing later in seed status or
serving a dead admin link. Document the list contract and its first-entry
search semantics, and keep the post-category cache key and tag in a tested
helper so a taxonomy rename cannot leave a stale cache entry.
