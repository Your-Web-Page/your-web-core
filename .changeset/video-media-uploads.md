---
'@your-web-page/yourweb-core': minor
---

Allow video uploads in the media library. Video is stored as the original file because the Sharp transformer only builds variants for images, `mediaKind`/`resolveMediaForDisplay` now report whether a document is an image, video or other file, and SEO image helpers ignore non-image artwork. Flattened media (`MediaAsset`) now carries the document's `updatedAt` so cards and detail pages can cache-bust replaced files, and `buildPageMetadata` falls back to the site image instead of the branded default when a page's artwork is a video. Form uploads remain open to any file type, so video already passes their validation.
