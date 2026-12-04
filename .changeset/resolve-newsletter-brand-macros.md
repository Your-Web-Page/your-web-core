---
'@your-web-page/yourweb-core': patch
---

Resolve macro tokens in the newsletter confirmation email's site brand. Settings store the site name as a macro token, and the confirmation route built its message before any renderer ran, so subscribers received literal `{{macros-site-name}}` text. The route now resolves that token with the same macro map and resolver that form emails use, and keeps the raw value only when it cannot resolve.
