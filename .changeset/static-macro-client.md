---
'@your-web-page/yourweb-core': patch
---

Import the shared Payload client statically in the macro cache so its dynamic and static readers cannot load two module instances and initialize Payload twice during prerendering.
