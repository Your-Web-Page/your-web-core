---
'@your-web-page/yourweb-core': minor
---

Replace the macro field's slash-triggered picker with a Payload `ReactSelect` in the field's label row, so inserting a macro is an explicit "Insert macro" dropdown instead of a hidden shortcut that hijacked every `/` typed into the field. Text and textarea fields no longer intercept keystrokes, so slashes can be typed normally again, and the token chips and hover previews stay.
