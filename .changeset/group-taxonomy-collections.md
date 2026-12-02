---
'@your-web-page/yourweb-core': minor
---

A group now lists the taxonomy collections its entries reference instead of
naming a single relationship field:

```ts
groupCollection: [
  {
    key: 'projects',
    page: ProjectsPage,
    collection: Projects,
    taxonomies: [ProjectTypes],
  },
];
```

Core uses the declared order for singular readers (search labels, post
categories) and the declared set for cache tags, seed wiping and seed status,
so another relationship earlier in the collection cannot silently become the
taxonomy. Sites that omit `taxonomies` keep the previous fallback: every named
relationship on the group collection is treated as a taxonomy. The `taxonomy`
field added in 0.19.0 is removed.
