---
'@your-web-page/yourweb-core': patch
---

Share one Payload initialization promise between CMS readers and the preview auth check, so a page and its preview gate cannot race into a duplicate Mongoose model registration.
