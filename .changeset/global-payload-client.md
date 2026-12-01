---
'@your-web-page/yourweb-core': patch
---

Keep the Payload initialization promise on globalThis. Next can evaluate the CMS client module in more than one server layer during prerendering, and a module-local promise then still initializes Payload twice and re-registers its Mongoose models.
