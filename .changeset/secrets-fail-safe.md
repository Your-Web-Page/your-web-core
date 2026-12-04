---
'@your-web-page/yourweb-core': patch
---

Make Stored credentials safe to use on a real database. The token-key guard no
longer counts rows left by the removed mock mode (so the owner can store a key
straight away), refuses the change when the connection check itself fails instead
of failing open, rejects a token key under 16 characters rather than reporting an
unusable one as stored, lets a stored credential be removed, and refuses to
overwrite a blob it cannot decrypt until the administrator confirms.
