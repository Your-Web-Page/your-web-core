---
'@your-web-page/yourweb-core': major
---

Remove the compatibility layers that outlived their features. The deep shims
`lib/cache/cms-cache` and `lib/routing/content-routes` are gone; import `/cache`
and `/routing` instead. The social connections schema no longer carries the
`mode` field, the mock-mode connection guards are removed, and boot deletes any
connection a previous mock mode left behind (its tokens and accounts were fake).
