---
'@your-web-page/yourweb-core': patch
---

Restore the macro field's normal vertical spacing. The field rendered its Payload input inside a bare wrapper, which skipped the `field-type` class that carries `margin-bottom: var(--spacing-field)`, so the following field sat flush against it in text and textarea fields alike.
