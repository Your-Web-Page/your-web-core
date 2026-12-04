---
'@your-web-page/yourweb-core': patch
---

Keep social reads closed when the one-time mock cleanup fails. A failed delete now leaves the Settings state empty and refuses provider calls until a later boot removes the old rows, instead of showing made-up connections as real.
