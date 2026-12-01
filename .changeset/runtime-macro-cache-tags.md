---
'@your-web-page/yourweb-core': patch
---

Read the configured site groups when building the macro cache plan instead of when the module loads. A custom group landing page installed by `defineSite` is now invalidated by a macro edit rather than keeping stale resolved macros.
