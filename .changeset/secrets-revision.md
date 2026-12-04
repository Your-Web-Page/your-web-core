---
'@your-web-page/yourweb-core': patch
---

Refuse a credentials save from a stale Settings page. The card sends the sealed
blob's revision, and if another session saved first the request is rejected with
"reload Settings" instead of silently writing back the older set of credentials.
