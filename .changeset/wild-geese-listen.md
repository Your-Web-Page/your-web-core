---
"@your-web-page/yourweb-core": patch
---

Harden the new operations features: make cache-safe announcement schedule helpers public, require an explicit POST to complete newsletter opt-in, check DNS answers before webhook delivery, include webhooks in health, and share the CSV safety helper across both authenticated exports. Settings, group pages, Navigation, Footer and opted-in site globals now emit content webhooks.
