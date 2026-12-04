---
'@your-web-page/yourweb-core': patch
---

Keep the loaded social secrets in one process-wide store. Next can load the
module once per bundle, so the cache filled at boot was not the one a route read:
after a restart the Settings card reported stored credentials as missing and
Connect stayed disabled. The store now lives on `globalThis`, the same way the
CMS client singleton does.
