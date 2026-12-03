---
"@your-web-page/yourweb-core": patch
---

Compare the newsletter confirmation POST origin against the request's actual host (including proxy headers), so consent works on previews and alternate domain names without weakening the cross-site check.
