---
"@your-web-page/yourweb-core": patch
---

Publish video from a project, not only photos. A media library video chosen for a social channel now reaches Facebook (a Page video post), Instagram (a Reel, or a video story) and LinkedIn (a multi-part video upload). Google Business keeps photo-only channels and says so. Video files are served through a new signed `/api/core/social/media-file` link, the admin preview plays the video, and Media accepts `video/quicktime`. The site Project type and mapper carry an optional `video` asset for the page.
