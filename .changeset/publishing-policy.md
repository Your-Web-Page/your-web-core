---
"@your-web-page/yourweb-core": minor
---

Add a data-driven publishing policy for group collections. Placements are independent destinations (`facebook-feed`, `facebook-story`, `instagram-feed`, `instagram-story`, `google-updates`, `google-photos`, `linkedin-feed`, `email-feed`), not channel booleans. Generated site collections now carry entry-level overrides, and the resolver applies group defaults, entry overrides, Handlebars copy, per-placement limits and the placement → entry → SEO → group → Settings → OG image chain. Unknown placements fail before the schema is built.
