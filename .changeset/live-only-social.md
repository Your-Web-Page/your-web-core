---
'@your-web-page/yourweb-core': major
---

Connect social accounts for real. The mock mode is gone, so connecting a provider
always runs its OAuth flow and stores the encrypted tokens in the
`social-connections` collection; `SOCIAL_TOKEN_KEY` and the provider app
credentials are required. `SOCIAL_MODE` and `SOCIAL_MOCK` are no longer read, and
a connection saved by the old mock mode reads as needs-reconnect instead of
pretending to publish.
