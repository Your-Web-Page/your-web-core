---
'@your-web-page/yourweb-core': patch
---

Sign social links even before `SOCIAL_TOKEN_KEY` is set. Signing OAuth state,
media URLs and unsubscribe links now falls back to a `PAYLOAD_SECRET`-derived key,
so an admin can render a draft and its image without a provider connected, while
token encryption still requires the explicit token key. The Settings cards say
"Connecting needs …" instead of "Live mode needs …", and the live banner only
appears when the server can encrypt tokens and every provider has credentials.
