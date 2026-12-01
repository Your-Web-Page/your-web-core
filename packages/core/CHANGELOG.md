# @your-web-page/yourweb-core

## 0.9.0

### Minor Changes

- [`c360f9c`](https://github.com/Your-Web-Page/your-web-core/commit/c360f9c82647309b1b1e4841dda45387840fc45e) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Give every publishing group its own `publishing-{collection}` defaults page. Editors can enable the group, enable each placement separately, and set default copy, image and subscriber email copy there; entries still override those values. The publish panel is now one section and one button per placement instead of a single publish-all composer, and the email action edits its subject, sender and HTML for that send. Subscriber email copy moved out of Social Integration, which now only owns the site-wide switch and the account connections. Existing Social Integration email values are copied onto the Posts defaults once at startup so an installed site keeps its copy.

- [`1f2473d`](https://github.com/Your-Web-Page/your-web-core/commit/1f2473dc94085f8d16dbf848620160e614411d19) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Add a data-driven publishing policy for group collections. Placements are independent destinations (`facebook-feed`, `facebook-story`, `instagram-feed`, `instagram-story`, `google-updates`, `google-photos`, `linkedin-feed`, `email-feed`), not channel booleans. Generated site collections now carry entry-level overrides, and the resolver applies group defaults, entry overrides, Handlebars copy, per-placement limits and the placement → entry → SEO → group → Settings → OG image chain. Unknown placements fail before the schema is built.

- [`7bafcd5`](https://github.com/Your-Web-Page/your-web-core/commit/7bafcd5536ba19784c079b0b51c74ef200b50893) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Add `SiteDefinition.siteCollections` and `createSiteCollection`, a reusable
  foundation for site-owned public collections. One definition now generates the
  standard entry fields (or minimal fields), public-read/admin-write access, admin
  group, automatic slug hook, SEO fields, redirect tracking and page-path
  reservation. Public paths are validated for duplicate and core-route collisions,
  Pages and Settings slugs cannot shadow them, and startup warns about existing
  Pages that do. `lib/cms/site-collections` supplies the matching read layer with
  macro resolution. Sites still own their routes and presentation; see
  `docs/site-collections.md` for the full API and integration contract.

- [`9b72cdc`](https://github.com/Your-Web-Page/your-web-core/commit/9b72cdcf7948036004a919de4817881ab37d9dc3) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Export the reusable `linkField` generator and let a site pass its own document collections and section options. The built-in five collections and sections remain the defaults, so existing fields are unchanged; a group collection can now expose its own targets without copying the link editor.

- [`7bafcd5`](https://github.com/Your-Web-Page/your-web-core/commit/7bafcd5536ba19784c079b0b51c74ef200b50893) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Let each site own its email design and region. `SiteDefinition.emailPresentation` is gone: core now has no email layout, brand palette or fallback template. A site supplies a complete `emailRenderer` callback, and core keeps only delivery mechanics (subscriber paging, SMTP, unsubscribe headers). The Posts publishing defaults now drive the subject template, From name/address and HTML, with a site-wide enable switch in Social Integration; core falls back to the Post title and the transport's default sender when they are absent. Post publication dates, RSS/article dates and form-email timestamps use the new `SiteDefinition.timeZone`. The generated forms plugin uses the site's `defaultToEmail` instead of `EMAIL_TO`, and the admin timezone default stays `UTC`; structured-data page IDs and service areas no longer contain one site's brand or province.

## 0.8.15

### Patch Changes

- Mark the Social Integration form as modified when an editor picks a different
  connected account, so choosing another business is actually saved. Payload only
  flips its form-level `modified` flag from a field's own setter; the account
  picker dispatched the change directly, so the form stayed clean, Save stayed
  disabled and the leave-without-saving prompt never appeared for Facebook,
  Instagram, LinkedIn or Google. The panel also says which account is waiting to
  be saved.

## 0.8.14

### Patch Changes

- Fix saving a different connected account and make the Google Profile publishing
  section identical to the other channels. Choosing another business in the
  account picker no longer marks its own value as the form's initial state, which
  had left the form "unmodified" and kept Save disabled; the Google Profile
  section now uses the same margins, the same "publish the latest changes"
  guard, the same timestamp wording and the same confirmation label as Facebook,
  Instagram and LinkedIn, and the enabled-but-not-connected warning covers every
  channel instead of Google alone.

## 0.8.13

### Patch Changes

- Make Google Business Profile publishing report what Google actually did. A
  created post's moderation state (live, processing, rejected) is now read from
  the API and shown after publishing instead of a blanket "published" message,
  a post whose photo Google refuses is still published without the photo, the
  panel's labels, success message and spacing match the Facebook, Instagram and
  LinkedIn panels, and a refused location list now reports Google's status and
  message so an unapproved project or a disabled API can be told apart from an
  account that manages no locations.

## 0.8.12

### Patch Changes

- Fix Google Business Profile connecting, disconnecting and publishing. The
  consent screen now always asks which Google account to use (`select_account`),
  so an editor is no longer stuck with the first email they signed in with; a
  connected Google panel gains a Reconnect button so switching accounts does not
  require disconnecting first; disconnecting revokes the grant at Google before
  clearing the stored tokens, so the app really is removed from the account; and
  an account with no Business Profile location now clears the connection and
  explains what is missing instead of saving a channel that never appears in the
  Publishing tab of Posts and Projects.

## 0.8.11

### Patch Changes

- Keep pre-Payload-4 `sizes` entries in the media fallback candidates again, warn separately for a substitute and a total failure for the same file, and stop both retries and fallback once the client request is aborted.

## 0.8.10

### Patch Changes

- Bound and instrument the media failure path: retry the same object twice (not three times) with jitter, retry only errors that look transient, and emit one warning per file when a substitute is served or every stored representation fails.
- Resolve the media collection through Payload's public config array and drop the unused legacy `sizes` field from fallback candidates.

## 0.8.9

### Patch Changes

- Retry a failed media read on the same object with a bounded, jittered backoff before substituting another image. The S3 provider intermittently returns 403 for objects that do exist when a page requests many images at once, and the adapter turns that into a 500; the retry recovers the transient case without serving the wrong image.
- Mark a substituted media response `no-store`, drop its validators, and keep it out of `CDN-Cache-Control` so Cloudflare cannot pin a different size or crop under the requested variant URL for four hours.
- Match the storage adapter's upload lookup (`draft`, hidden fields, and the persisted-prefix guard) when collecting fallback filenames, so an unprefixed `_next/image` request resolves the same document the adapter uses.

## 0.8.8

### Patch Changes

- Resolve the media document for unprefixed file requests so missing image variants still fall back to a stored copy when the browser loads them through `_next/image`, and continue fallback when the storage handler throws.

## 0.8.7

### Patch Changes

- Keep the prerendered cache during `next build` and container startup, and serve the original or another stored size when a CMS media variant is missing from S3.

## 0.8.6

### Patch Changes

- Make post category filtering case-insensitive, filter the full non-post search
  index instead of a fixed page, and move Payload initialization inside the
  search error boundary.

## 0.8.5

### Patch Changes

- Apply public search query and category filters after normalization so stale
  project and FAQ index rows still match, and return a generic 500 response
  without exposing internal error messages.

## 0.8.4

### Patch Changes

- Resolve project types into public search category labels and preserve project
  tag strings in the public result projection.

## 0.8.3

### Patch Changes

- Return a strict public projection for non-post search results, resolve FAQ and
  project category labels, and stop exposing internal Payload fields through the
  public search endpoint.

## 0.8.2

### Patch Changes

- Resolve search-index rows that only store a related document id, map FAQ
  `question`/`keyId` fields into search results, and omit drafts or rows without a
  usable title and slug.

## 0.8.1

### Patch Changes

- Restrict REST reads of the internal search index to authenticated admins. The public search endpoint keeps working through its server-side override, while anonymous calls to Payload's `/api/search` no longer expose indexed documents.

## 0.8.0

### Minor Changes

- [`00b9577`](https://github.com/Your-Web-Page/your-web-core/commit/00b95772359c3c3fd2cf8877b94adbfa15a45925) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Move the OAuth callback paths under `/api/core/socials/*` and remove the dependency on legacy `/api/socials/*` rewrites. Sites must update their Google, LinkedIn, and Meta authorized redirect URIs to the new paths.

## 0.7.0

### Minor Changes

- Publish the core under the `@your-web-page` scope now that the source repository belongs to the Your-Web-Page organization. Sites should install `@your-web-page/yourweb-core` and update their import map and package imports; the API is unchanged from the 0.7.0 changes below.
- Keep duplicate admin component paths out of the sidebar and add the `useCoreAdminDefaults: false` opt-out for sites that provide their own complete navigation. The moved SeedBanner and SectionsNavVisibility components keep their original router refresh and pathname behavior.

## 0.6.0

### Minor Changes

- Move the shared Payload admin components into the package. Slug, publishing, social OAuth, HTML preview, seed/cache tools and the default sidebar links now resolve from `@abdulmalik813/yourweb-core/payload/components/*`, so a site keeps only its own brand components and configuration. Core also supplies the default View site, cache-clear and section-visibility sidebar entries.

## 0.5.0

### Minor Changes

- Core now supplies the admin auth collection, Canadian timezone choices and live-preview wiring by default. Sites can keep adding Payload features, extend core collections/globals with site fields, append page blocks, pass through any top-level Payload option, run schema plugins before core coverage, register extra collection/global slugs for redirects, search and SEO, and resolve canonical URLs for custom SEO entries. Extension slugs are validated against the assembled config at startup and custom SEO requires a URL resolver.

## 0.4.2

### Patch Changes

- Export `coreAdmin` and the core schema lists from the public entry point, make
  the packaged README example runnable, and centralize the collection lists used
  by redirects, search and SEO.

## 0.4.1

### Patch Changes

- Add the brand-derived `coreAdmin` helper, cover the default backend assembly
  with a core test, and include package README and changelog files in the packed
  artifact.

## 0.4.0

### Minor Changes

- Core now supplies the standard collections, globals, plugin stack, media
  transforms, scheduled jobs, generated-types location and startup migrations.
  Sites only provide their brand/admin panel, database adapter, content pack and
  MCP copy, or deliberately append their own collections, globals and plugins.
