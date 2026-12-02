---
'@your-web-page/yourweb-core': patch
---

Give recovered inline Macro blocks unique ids across paragraphs and cache the macro key lookup for each request, so legacy rich fields do not duplicate editor keys or query the collection once per field.
