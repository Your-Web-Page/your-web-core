---
'@your-web-page/yourweb-core': patch
---

Stop appending the static Settings config alongside the per-site Settings generated from the declared groups. The duplicate slug made Payload fail at startup with a duplicate Mongoose discriminator named `settings`.
