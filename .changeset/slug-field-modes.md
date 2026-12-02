---
'@your-web-page/yourweb-core': minor
---

Give the slug field explicit Auto, Locked and Manual modes. Lock now actually makes the slug read-only (it previously read "Locked" while staying editable), Auto generates the slug from the title and keeps it in sync, and Unlock always drops to Manual so an automatic write can never overwrite what an editor typed. The field also honours the field's own readOnly setting instead of always rendering an editable input, and the helper line states which mode is active.
