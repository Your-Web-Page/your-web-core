---
'@your-web-page/yourweb-core': minor
---

Remove the publishing subsystem, social channel connections and subscriber email so the feature can be rebuilt from a clean schema. Posts and Projects no longer carry publishing tabs or channel status fields; the Social Integration global, Subscribers collection, publishing defaults globals, publishing and social API routes, MCP publishing tools and the site email-renderer hook are gone.