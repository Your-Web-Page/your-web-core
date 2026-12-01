---
"@your-web-page/yourweb-core": minor
---

Add `SiteDefinition.siteCollections` and `createSiteCollection`, a reusable
foundation for site-owned public collections. One definition now generates the
standard entry fields (or minimal fields), public-read/admin-write access, admin
group, automatic slug hook, SEO fields, redirect tracking and page-path
reservation. Public paths are validated for duplicate and core-route collisions,
Pages and Settings slugs cannot shadow them, and startup warns about existing
Pages that do. `lib/cms/site-collections` supplies the matching read layer with
macro resolution. Sites still own their routes and presentation; see
`docs/site-collections.md` for the full API and integration contract.
