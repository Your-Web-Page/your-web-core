---
'@your-web-page/yourweb-core': minor
---

Move the OAuth callback paths under `/api/core/socials/*` and remove the dependency on legacy `/api/socials/*` rewrites. Sites must update their Google, LinkedIn, and Meta authorized redirect URIs to the new paths.
