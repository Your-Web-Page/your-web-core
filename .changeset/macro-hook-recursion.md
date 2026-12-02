---
'@your-web-page/yourweb-core': patch
---

Do not query the macros collection from the macro URL field's own read hook; a legacy URL string would otherwise recurse while the macro document is loading.
