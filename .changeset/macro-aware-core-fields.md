---
'@your-web-page/yourweb-core': minor
---

Every remaining core text field now accepts macros: the footer tagline and column labels, the navigation dropdown eyebrow, heading and view-all label, the media alt text, caption and licensing credit, and the shared site-collection title and summary all use the macro text field, so `{{macros-key}}` tokens and the insert-macro control work there. A licence page URL keeps the plain URL field because it is an address, not copy. New coverage tests walk every core collection, global, generated Settings and site-collection default, and fail if a text, textarea or rich-text field ships without the macro editor.
