---
"@your-web-page/yourweb-core": minor
---

Let each site own its email design and region. `SiteDefinition.emailPresentation` is gone: core now has no email layout, brand palette or fallback template. A site supplies a complete `emailRenderer` callback, and core keeps only delivery mechanics (subscriber paging, SMTP, unsubscribe headers). The site's optional Email settings now drive the subject template, From name/address and enable switch; core falls back to the Post title and the transport's default sender when they are absent. Post publication dates, RSS/article dates and form-email timestamps use the new `SiteDefinition.timeZone`. The generated forms plugin uses the site's `defaultToEmail` instead of `EMAIL_TO`, and the admin timezone default stays `UTC`; structured-data page IDs and service areas no longer contain one site's brand or province.
