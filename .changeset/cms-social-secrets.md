---
'@your-web-page/yourweb-core': minor
---

Let an administrator store social credentials in the CMS. Social publishing now
has a **Server secrets** card for the token key and the Meta, Google and LinkedIn
app credentials; the values are AES-GCM sealed with a `PAYLOAD_SECRET`-derived
vault key on the hidden social-settings global, never returned to the browser,
and loaded on boot so connecting works without a redeploy. Environment variables
still take precedence, and changing the token key while accounts are connected is
refused because their tokens are encrypted with it.
