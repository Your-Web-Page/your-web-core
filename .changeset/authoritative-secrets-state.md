---
'@your-web-page/yourweb-core': patch
---

Serve the stored credentials' state from a fresh read, so a boot that could not
reach the database no longer leaves the card claiming the values are unreadable
(and offering to replace them). Replacement now needs the explicit checkbox, not
an automatic flag, and a stored credential that the environment shadows is
reported and can be removed instead of silently surviving behind the env value.
