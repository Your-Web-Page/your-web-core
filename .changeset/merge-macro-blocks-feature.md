---
'@your-web-page/yourweb-core': patch
---

Merge the inline macro block into a site's existing lexical `BlocksFeature`. Appending a second `blocks` feature made Payload keep only the last one, silently dropping site blocks such as `mediaBlock` and `linkBlock` from a macro-aware editor.
