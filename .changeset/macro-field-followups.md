---
'@your-web-page/yourweb-core': patch
---

Make the macro picker work in textarea fields by capturing the slash key at the field wrapper, and reject a custom rich-text editor that cannot accept the macro block instead of marking it macro-aware without one. An explicitly empty `groupCollection` now stays empty rather than restoring core's legacy five groups.
