---
'@your-web-page/yourweb-core': minor
---

Move Pages, the five content collections and their landing-page globals out of core so each site owns and passes its actual schema. Core now requires both `page` and `groupCollection`, derives section caches and SEO entirely from those declarations, validates macro tokens typed into rich text, and gives macro text fields an explicit insert control.
