---
"@your-web-page/yourweb-core": minor
---

Give every publishing group its own `publishing-{collection}` defaults page. Editors can enable the group, enable each placement separately, and set default copy, image and subscriber email copy there; entries still override those values. The publish panel is now one section and one button per placement instead of a single publish-all composer, and the email action edits its subject, sender and HTML for that send. Subscriber email copy moved out of Social Integration, which now only owns the site-wide switch and the account connections. Existing Social Integration email values are copied onto the Posts defaults once at startup so an installed site keeps its copy.
