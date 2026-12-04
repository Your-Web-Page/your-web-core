---
'@your-web-page/yourweb-core': patch
---

Always sign social links with `PAYLOAD_SECRET`, never with `SOCIAL_TOKEN_KEY`.
Adding or rotating the encryption key would otherwise change every signature,
breaking the images stored in drafts and the unsubscribe links in delivered
email. A test now signs a media URL, adds the token key, and verifies the same
URL still passes. The social Settings card also uses the admin's real colour
tokens, so readiness warnings and errors are visible instead of inheriting body
text.
