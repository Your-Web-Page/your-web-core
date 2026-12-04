---
'@your-web-page/yourweb-core': patch
---

Name the list on the newsletter confirmation pages from the site's own Settings. The pages printed a hardcoded "Newsletter" eyebrow, which contradicts a site that calls its feed section "Threads" or renames it there later. The eyebrow now comes from the feed section's Settings label at request time, and is left out when the site has no feed section or the label cannot be read.
