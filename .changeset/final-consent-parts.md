---
'@your-web-page/yourweb-core': patch
---

Add the compliance row to the final email document, after the site's wrapper runs, so a wrapper that returns a full HTML document without a table still carries the row inside one. A draft saved before the custom-text flag keeps its own text part, and the text part uses the same business name as the HTML footer.
