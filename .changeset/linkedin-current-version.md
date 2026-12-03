---
'@your-web-page/yourweb-core': patch
---

Use the current LinkedIn API version and make image-status reads best effort, so a write-only token can still publish an image. Also accept the `organizationTarget` shape returned by older organization ACL responses.