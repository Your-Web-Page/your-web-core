---
'@your-web-page/yourweb-core': patch
---

Show each social channel tab as the platform's own post: a Facebook feed card, a Facebook or Instagram story, an Instagram post, a LinkedIn feed card, a Google Business update or photo, and the email exactly as the inbox renders it, with the template fields in a collapsed section below and the preview item named above the mock. A Facebook post with a photo now uploads that photo to the Page's feed and puts the template link in the caption, and a link with no photo goes to `/feed` as message plus link; neither call sends `picture`, `name` or `description`, which Graph answers with "(#100) Only owners of the URL have the ability to specify the picture, name, thumbnail or description params".
