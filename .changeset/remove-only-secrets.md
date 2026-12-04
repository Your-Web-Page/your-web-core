---
'@your-web-page/yourweb-core': patch
---

Accept a `/social/secrets` request that only removes a credential. The route
required a `secrets` object, so the Settings card's Remove link was rejected with
400 and the stored value stayed; the body parser is now shared with the tests and
accepts save, remove, or both.
