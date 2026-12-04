# @your-web-page/yourweb-core

## 2.0.6

### Patch Changes

- [`f3411d4`](https://github.com/Your-Web-Page/your-web-core/commit/f3411d466bd388b06e52717d22ee8c5a442824c6) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep the compliance row inside the message card when a site wraps the email, so it stays with the message instead of sitting on the page background between the card and the outer layout table. A site that filters the newsletter collection out now answers 404 on core's newsletter routes instead of a 503, and the health configuration helper stays a pure environment reader.

## 2.0.5

### Patch Changes

- [`b7cbc57`](https://github.com/Your-Web-Page/your-web-core/commit/b7cbc57cec15d299221318878d1ba8741dfd11d2) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Show each social channel tab as the platform's own post: a Facebook feed card, a Facebook or Instagram story, an Instagram post, a LinkedIn feed card, a Google Business update or photo, and the email exactly as the inbox renders it, with the template fields in a collapsed section below and the preview item named above the mock. A Facebook post with a photo now uploads that photo to the Page's feed and puts the template link in the caption, and a link with no photo goes to `/feed` as message plus link; neither call sends `picture`, `name` or `description`, which Graph answers with "([#100](https://github.com/Your-Web-Page/your-web-core/issues/100)) Only owners of the URL have the ability to specify the picture, name, thumbnail or description params".

- [`b7cbc57`](https://github.com/Your-Web-Page/your-web-core/commit/b7cbc57cec15d299221318878d1ba8741dfd11d2) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Hide a group's social tab until its channel is switched on in Settings and its account is connected. The group's social global now carries a server-derived channel list, so an unconnected provider no longer offers templates that cannot publish, and a lookup that fails leaves every tab visible instead of blanking the screen.

## 2.0.4

### Patch Changes

- [`6e4ab14`](https://github.com/Your-Web-Page/your-web-core/commit/6e4ab14024ad702a902e07541e1c415f39011b9c) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Add the compliance row to the final email document, after the site's wrapper runs, so a wrapper that returns a full HTML document without a table still carries the row inside one. A draft saved before the custom-text flag keeps its own text part, and the text part uses the same business name as the HTML footer.

## 2.0.3

### Patch Changes

- [`948a50a`](https://github.com/Your-Web-Page/your-web-core/commit/948a50a266309ca2a1c1b42ae8e9f53c780c101c) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Send each marketing-email recipient a plain-text part built from that recipient's own HTML, so its unsubscribe link names them instead of the preview address, and append the consent and unsubscribe paragraph to a custom text template. A full HTML email with no table now gets the compliance row inside a presentation table, and a boot that cannot inspect the connection store reports social as degraded instead of failing open.

## 2.0.2

### Patch Changes

- [`8f167ca`](https://github.com/Your-Web-Page/your-web-core/commit/8f167ca24a7ed0c8f2e0d3d93a2f1f58cd9ab6ef) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep the consent and unsubscribe row inside the message table for full HTML social emails, so clients do not drop text that CASL requires.

## 2.0.1

### Patch Changes

- [`c18f0a2`](https://github.com/Your-Web-Page/your-web-core/commit/c18f0a2ae6cf73806529417cee9a7b12660711c9) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep social reads closed when the one-time mock cleanup fails. A failed delete now leaves the Settings state empty and refuses provider calls until a later boot removes the old rows, instead of showing made-up connections as real.

## 2.0.0

### Major Changes

- [`6447507`](https://github.com/Your-Web-Page/your-web-core/commit/6447507c8a8fc14351d63263b154b6e47019b445) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Remove the compatibility layers that outlived their features. The deep shims
  `lib/cache/cms-cache` and `lib/routing/content-routes` are gone; import `/cache`
  and `/routing` instead. The social connections schema no longer carries the
  `mode` field, the mock-mode connection guards are removed, and boot deletes any
  connection a previous mock mode left behind (its tokens and accounts were fake).

## 1.1.5

### Patch Changes

- [`c69accc`](https://github.com/Your-Web-Page/your-web-core/commit/c69accc90ff3e823c17fcbe5e6a7a7884ec8412c) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Refuse a credentials save from a stale Settings page. The card sends the sealed
  blob's revision, and if another session saved first the request is rejected with
  "reload Settings" instead of silently writing back the older set of credentials.

## 1.1.4

### Patch Changes

- [`7f34e8f`](https://github.com/Your-Web-Page/your-web-core/commit/7f34e8f90c20a31e1d4b2482dc82ecf4887c1183) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Serve the stored credentials' state from a fresh read, so a boot that could not
  reach the database no longer leaves the card claiming the values are unreadable
  (and offering to replace them). Replacement now needs the explicit checkbox, not
  an automatic flag, and a stored credential that the environment shadows is
  reported and can be removed instead of silently surviving behind the env value.

## 1.1.3

### Patch Changes

- [`2e4aac7`](https://github.com/Your-Web-Page/your-web-core/commit/2e4aac7aef6ad2d4196db4b7e264483c39114041) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Accept a `/social/secrets` request that only removes a credential. The route
  required a `secrets` object, so the Settings card's Remove link was rejected with
  400 and the stored value stayed; the body parser is now shared with the tests and
  accepts save, remove, or both.

## 1.1.2

### Patch Changes

- [`0619f06`](https://github.com/Your-Web-Page/your-web-core/commit/0619f06b1d49a508a057dcba82d3b9eeea436f5d) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Make Stored credentials safe to use on a real database. The token-key guard no
  longer counts rows left by the removed mock mode (so the owner can store a key
  straight away), refuses the change when the connection check itself fails instead
  of failing open, rejects a token key under 16 characters rather than reporting an
  unusable one as stored, lets a stored credential be removed, and refuses to
  overwrite a blob it cannot decrypt until the administrator confirms.

## 1.1.1

### Patch Changes

- [`e7dbf44`](https://github.com/Your-Web-Page/your-web-core/commit/e7dbf4468e2051d6282df9e88ff25a0370d3692f) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep the loaded social secrets in one process-wide store. Next can load the
  module once per bundle, so the cache filled at boot was not the one a route read:
  after a restart the Settings card reported stored credentials as missing and
  Connect stayed disabled. The store now lives on `globalThis`, the same way the
  CMS client singleton does.

## 1.1.0

### Minor Changes

- [`93c349b`](https://github.com/Your-Web-Page/your-web-core/commit/93c349beff06318836377042eda4c8bf50946b60) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Let an administrator store social credentials in the CMS. Social publishing now
  has a **Server secrets** card for the token key and the Meta, Google and LinkedIn
  app credentials; the values are AES-GCM sealed with a `PAYLOAD_SECRET`-derived
  vault key on the hidden social-settings global, never returned to the browser,
  and loaded on boot so connecting works without a redeploy. Environment variables
  still take precedence, and changing the token key while accounts are connected is
  refused because their tokens are encrypted with it.

## 1.0.4

### Patch Changes

- [`da1208d`](https://github.com/Your-Web-Page/your-web-core/commit/da1208d056788caf409d51fbd8539da7d1bdf890) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Draw the social error card's left border with a real colour; it referenced a
  `--color-red-500` token this admin does not define, so a failed connection looked
  like ordinary text. Also covers the Meta code exchange end to end: a stubbed
  token endpoint and account listing now prove the connection that Settings saves
  contains only encrypted tokens.

## 1.0.3

### Patch Changes

- [`c239e55`](https://github.com/Your-Web-Page/your-web-core/commit/c239e55d9c2e7c3c0c12f66519e7827c6c601d60) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Always sign social links with `PAYLOAD_SECRET`, never with `SOCIAL_TOKEN_KEY`.
  Adding or rotating the encryption key would otherwise change every signature,
  breaking the images stored in drafts and the unsubscribe links in delivered
  email. A test now signs a media URL, adds the token key, and verifies the same
  URL still passes. The social Settings card also uses the admin's real colour
  tokens, so readiness warnings and errors are visible instead of inheriting body
  text.

## 1.0.2

### Patch Changes

- [`07994d3`](https://github.com/Your-Web-Page/your-web-core/commit/07994d37c0792c138b789e62b9ee91169dfc9268) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Sign social links even before `SOCIAL_TOKEN_KEY` is set. Signing OAuth state,
  media URLs and unsubscribe links now falls back to a `PAYLOAD_SECRET`-derived key,
  so an admin can render a draft and its image without a provider connected, while
  token encryption still requires the explicit token key. The Settings cards say
  "Connecting needs …" instead of "Live mode needs …", and the live banner only
  appears when the server can encrypt tokens and every provider has credentials.

## 1.0.1

### Patch Changes

- [`8ad81d1`](https://github.com/Your-Web-Page/your-web-core/commit/8ad81d14ce0a6aa84987350e0cb983957a0d5444) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Hide the fake account names and selections on a connection saved by the removed
  mock mode. The card shows needs-reconnect with no Page, Instagram, Google or
  LinkedIn names until the provider is connected for real.

## 1.0.0

### Major Changes

- [`892cf28`](https://github.com/Your-Web-Page/your-web-core/commit/892cf28a70f413ccdbc7a242eb2bac11b7895f30) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Connect social accounts for real. The mock mode is gone, so connecting a provider
  always runs its OAuth flow and stores the encrypted tokens in the
  `social-connections` collection; `SOCIAL_TOKEN_KEY` and the provider app
  credentials are required. `SOCIAL_MODE` and `SOCIAL_MOCK` are no longer read, and
  a connection saved by the old mock mode reads as needs-reconnect instead of
  pretending to publish.

## 0.33.6

### Patch Changes

- [`6af4102`](https://github.com/Your-Web-Page/your-web-core/commit/6af4102d0c495307cfbffea83351297040929e40) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Word the unsubscribe result pages without the name "newsletter", so they read the
  same on a site that calls its updates something else.

## 0.33.5

### Patch Changes

- [`0eacb52`](https://github.com/Your-Web-Page/your-web-core/commit/0eacb52177cc1423ea621596e81191b8bb16f088) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Name the list on the newsletter confirmation pages from the site's own Settings. The pages printed a hardcoded "Newsletter" eyebrow, which contradicts a site that calls its feed section "Threads" or renames it there later. The eyebrow now comes from the feed section's Settings label at request time, and is left out when the site has no feed section or the label cannot be read.

## 0.33.4

### Patch Changes

- [`30b6626`](https://github.com/Your-Web-Page/your-web-core/commit/30b6626ba9a184a7263cc3f1d4f8f032c0c7ac99) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Resolve macro tokens in the newsletter confirmation email's site brand. Settings store the site name as a macro token, and the confirmation route built its message before any renderer ran, so subscribers received literal `{{macros-site-name}}` text. The route now resolves that token with the same macro map and resolver that form emails use, and keeps the raw value only when it cannot resolve.

## 0.33.3

### Patch Changes

- [`1103db3`](https://github.com/Your-Web-Page/your-web-core/commit/1103db37362a4bf1b855c79229c9732b9fb5dc64) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Accept relationship-wrapped macro blocks when validating a save, re-read the macro collection before reporting a missing reference, prime update transactions as well as creates, and clear macro-dependent caches once more after the database commit, including Settings and other globals. The admin macro picker now reloads without browser caching so a newly saved value is visible immediately. Also label the Settings name fields as Site name and Legal name.

## 0.33.2

### Patch Changes

- [`5ef79ef`](https://github.com/Your-Web-Page/your-web-core/commit/5ef79ef5bae2fa5b7a9cf87f8f6e6895825aa78c) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep the Site tools CSV and health links on core's fixed `/api/core` dispatcher when a site changes Payload's own API route, and clarify that the existing Form Submissions sidebar entry is separate from the new tools.

## 0.33.1

### Patch Changes

- [`4f3fa1c`](https://github.com/Your-Web-Page/your-web-core/commit/4f3fa1c2ca9ab409f8bc724316908e971fe8a628) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Build the Site tools destinations from Payload's configured admin and API routes instead of hardcoded `/admin` and `/api` paths, and cover the rendered links in the core test suite.

## 0.33.0

### Minor Changes

- [`33db2ad`](https://github.com/Your-Web-Page/your-web-core/commit/33db2ad3c41b725db8745dacfcc6e5339a0a9017) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Move the newsletter, contact inbox, webhook, announcement and health entry points onto one admin-only **Site tools** global. The new feature collections no longer add sidebar groups, and core no longer injects CSV export links into the sidebar, so existing admin navigation stays intact.

## 0.32.4

### Patch Changes

- [`c3c08be`](https://github.com/Your-Web-Page/your-web-core/commit/c3c08beddc2efc3267f3e4cd3e8135bdd1968405) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Compare the newsletter confirmation POST origin against the request's actual host (including proxy headers), so consent works on previews and alternate domain names without weakening the cross-site check.

## 0.32.3

### Patch Changes

- [`582627b`](https://github.com/Your-Web-Page/your-web-core/commit/582627b98091880aae776e92872ebc634dfdd110) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Allow the newsletter confirmation POST on an allowed preview origin as well as the configured canonical origin.

## 0.32.2

### Patch Changes

- [`329fc8b`](https://github.com/Your-Web-Page/your-web-core/commit/329fc8bb82a4ad96d0a42d60a5934480af1b79cf) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Harden the new operations features: make cache-safe announcement schedule helpers public, require an explicit POST to complete newsletter opt-in, check DNS answers before webhook delivery, include webhooks in health, and share the CSV safety helper across both authenticated exports. Settings, group pages, Navigation, Footer and opted-in site globals now emit content webhooks.

## 0.32.1

### Patch Changes

- [`8a7028e`](https://github.com/Your-Web-Page/your-web-core/commit/8a7028eafe737bd0be29c1fe34a9bbb846e891d2) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Rename the webhook delivery collection field to avoid Mongoose's reserved `collection` schema path and keep delivery records clean.

## 0.32.0

### Minor Changes

- [`251a4b7`](https://github.com/Your-Web-Page/your-web-core/commit/251a4b77f28a258d222489860c1576a8f98a0c1a) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Add reusable audience and operations features: newsletter double opt-in with signed tokens and CSV export, a contact-form inbox with statuses/notes/authenticated CSV, signed outbound content webhooks, a public health endpoint, and a scheduled editor-managed announcement bar in Settings.

## 0.31.1

### Patch Changes

- [`87238f6`](https://github.com/Your-Web-Page/your-web-core/commit/87238f60db8223d32943df5c9c24a86bee9537fd) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Use the current LinkedIn API version and make image-status reads best effort, so a write-only token can still publish an image. Also accept the `organizationTarget` shape returned by older organization ACL responses.

## 0.31.0

### Minor Changes

- [`76da3fa`](https://github.com/Your-Web-Page/your-web-core/commit/76da3fa20dd2082090efb1b25e4f6bb896344a21) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Make live social publishing match the providers: Instagram publishes with the selected Page token, LinkedIn refreshes expiring tokens, escapes Little Text, polls image processing, and publishes through the versioned REST image/post API with current organization ACL discovery, Google photo categories use the real `ADDITIONAL`/`TEAMS` enum, Facebook uses one photo call or one picture link post, Meta refuses to save a connection when it cannot upgrade to a long-lived token, mock connections are blocked in live mode, and Settings reports exactly which provider and SMTP credentials are missing.

## 0.30.1

### Patch Changes

- [`895c42e`](https://github.com/Your-Web-Page/your-web-core/commit/895c42e0383f05827cefca97731485c4556a2379) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Fix the remaining social publishing defaults: testimonials quote the customer instead of their location, testimonial logs use the author name rather than “Untitled,” email CC/BCC recipients get one copy instead of one per primary recipient, provider account changes keep unsaved email edits, OAuth results are shown after returning to Settings, and root-field token defaults are matched correctly.

## 0.30.0

### Minor Changes

- [`46c3ce0`](https://github.com/Your-Web-Page/your-web-core/commit/46c3ce0d19c2eafcf8d3c5a50176d504ffbe1c3c) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Simplify social images to one clear choice per channel: automatic (the item image, then its SEO images), a media library image, or none. Stories are now image-only because Meta's API publishes no caption for them, every channel publishes one image, Google Business photos default to a harmless "Other photo" category, and the Email image stays inline while its checkbox only adds an attachment. Saved templates that used the old primary/fallback chain keep resolving.

## 0.29.0

### Minor Changes

- [`2c85b6c`](https://github.com/Your-Web-Page/your-web-core/commit/2c85b6c8ac241a3131a55a855571cdc9f4d56d8b) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Add social publishing: per-group template globals for Facebook, Instagram, Google Business Profile, LinkedIn and email; OAuth connections; schema-derived tokens and image fallbacks; channel previews; Payload jobs with retry, backoff and duplicate protection; CASL-compliant email; and a mock mode for local review.

### Patch Changes

- [`1c22abc`](https://github.com/Your-Web-Page/your-web-core/commit/1c22abce2c736ba4419e1b24e3c2e87de8c66848) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Saving from the standalone preview's editor with Escape or the close button refreshes the preview page, so the draft that was just written is what the editor sees.

## 0.27.0

### Minor Changes

- Add a live-editing switch to the preview toolbar, close the block editor with Escape even when the key lands in the preview iframe, and stop click-drag from selecting text inside editable blocks. The block editor no longer carries a per-editor highlight-outline control.

## 0.26.0

### Minor Changes

- Make live-preview click-to-edit work outside the admin and open fully.

  The preview runtime now falls back to a standalone mode when no admin window answers, so the site's own `/preview` page can open the editor instead of ignoring clicks. The admin bridge opens a compact centered editor (not the side drawer or a full-screen takeover), accepts field-level selections, supports right-click for the whole block, and can auto-open from `visualEdit*` URL params when the site hosts the admin editor in an iframe. A host that cannot show the admin chrome can keep the iframe hidden behind its own loading card until the editor announces it is ready. Collection detail pages mark their root document fields with a `document` selection, so a service, project or post opens the right document record. Saving from the editor writes the document, uses the publish action only when the document is published and the user may publish, prompts before discarding unsaved edits, and tells the preview to refresh.

## 0.25.2

### Patch Changes

- [`9d14ea1`](https://github.com/Your-Web-Page/your-web-core/commit/9d14ea179680272f268356ec0bba6fc3d0bf5196) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Cap uploads at 100 MB so a single media or public form file cannot exhaust the process or the in-memory virus scanner.

## 0.25.1

### Patch Changes

- [`56671e8`](https://github.com/Your-Web-Page/your-web-core/commit/56671e8c870bf13c3edc91d08d798a6cc82fc57d) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep required macro fields required: the macro validator now rejects empty required text and rich-text values instead of replacing Payload's built-in check.

## 0.25.0

### Minor Changes

- [`192d60c`](https://github.com/Your-Web-Page/your-web-core/commit/192d60c7faf981e7751027922bc92c2c3c854d88) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Add inline block editing to live preview. A site renders `<VisualEditing />` in its draft preview and wraps each page block in `<EditableBlock field="layout" index={index} blockType={block.blockType} enabled={draft}>`; clicking a block then opens that block's own fields in a Payload drawer bound to the document form, and the normal save refreshes the preview. The new `createVisualEditorPlugin` attaches the admin bridge to live-preview collections and globals, and only accepts messages from the preview window it opened, on an allowed origin.

- [`e0ac15f`](https://github.com/Your-Web-Page/your-web-core/commit/e0ac15f44b167ce12a9d8281c758a9946481ea6c) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Allow video uploads in the media library. Video is stored as the original file because the Sharp transformer only builds variants for images, `mediaKind`/`resolveMediaForDisplay` now report whether a document is an image, video or other file, and SEO image helpers ignore non-image artwork. Flattened media (`MediaAsset`) now carries the document's `updatedAt` so cards and detail pages can cache-bust replaced files, and `buildPageMetadata` falls back to the site image instead of the branded default when a page's artwork is a video. Form uploads remain open to any file type, so video already passes their validation.

## 0.24.0

### Minor Changes

- [`71c61e1`](https://github.com/Your-Web-Page/your-web-core/commit/71c61e175ac9b6e55137de9a68fe1ca82d248628) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Every remaining core text field now accepts macros: the footer tagline and column labels, the navigation dropdown eyebrow, heading and view-all label, the media alt text, caption and licensing credit, and the shared site-collection title and summary all use the macro text field, so `{{macros-key}}` tokens and the insert-macro control work there. A licence page URL keeps the plain URL field because it is an address, not copy. New coverage tests walk every core collection, global, generated Settings and site-collection default, and fail if a text, textarea or rich-text field ships without the macro editor.

## 0.23.0

### Minor Changes

- [`ab53dde`](https://github.com/Your-Web-Page/your-web-core/commit/ab53dde75f6c17317ac85c50374ff446f7b13c72) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - The page layout is now site-owned. Core no longer ships the hero, content, CTA,
  card-grid and other page blocks, the page field vocabulary, the config-time
  card-grid rebasing, block-specific seed link normalization, the hero-based SEO
  description fallback, or page-layout-based cache lookups. Sites keep their own
  layout field and pass it through `page`, exactly like the rest of their schema.
  Seeded link normalization now upgrades any structured link in any page field,
  global or Lexical tree, and link targets and cache invalidation derive from the
  declared groups, so a site can add, rename or replace blocks without a core
  change. Seed verification also no longer requires a field named `layout`;
  sites verify their own seeded content through the pack's `verify`.
  
  Settings text and textarea fields are all macro-aware (except the structural
  section slug and canonical domain), so every editable value accepts macros.

## 0.22.0

### Minor Changes

- [`11eddd4`](https://github.com/Your-Web-Page/your-web-core/commit/11eddd4af8590df5355deac59aba40eb754f44f9) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Add inline visual editor plugin (`createVisualEditorPlugin`), admin `VisualEditorBridge`, and `@your-web-page/yourweb-core/visual-editor` frontend SDK (`VisualEditing`, `payloadEditable`/`pve`).

## 0.21.8

### Patch Changes

- [`57f7eff`](https://github.com/Your-Web-Page/your-web-core/commit/57f7eff035a004241b4f6830c1eeaf5814dafad3) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Store the map address as single-line macro text: the map uses it as one geocoding query and its links are separate buttons, so a textarea implies line breaks the map cannot use.

## 0.21.7

### Patch Changes

- [`447f13b`](https://github.com/Your-Web-Page/your-web-core/commit/447f13b1be3d5fdc63fc1ccf507b6cdc6f13aab7) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Give recovered inline Macro blocks unique ids across paragraphs and cache the macro key lookup for each request, so legacy rich fields do not duplicate editor keys or query the collection once per field.

## 0.21.6

### Patch Changes

- [`21229f0`](https://github.com/Your-Web-Page/your-web-core/commit/21229f0f94dc69ec2c4e7ddb38fa9a41886aede9) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Do not query the macros collection from the macro URL field's own read hook; a legacy URL string would otherwise recurse while the macro document is loading.

## 0.21.5

### Patch Changes

- [`0ba82ba`](https://github.com/Your-Web-Page/your-web-core/commit/0ba82bad28609f23a04a76d11d24ce5d9f06c475) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Restore known macro tokens as inline Macro blocks when coercing a legacy plain string into a rich field, so contact details and answers flattened by 0.21.1 keep their mailto, tel and page links.

## 0.21.4

### Patch Changes

- [`e7f81b3`](https://github.com/Your-Web-Page/your-web-core/commit/e7f81b31bd14d53566258bcd5d97cfdcf7f2ae02) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep plain string newlines as separate paragraphs when coercing a rich field, so flattened contact details, answers and card copy do not collapse onto one line.

## 0.21.3

### Patch Changes

- [`5887d7a`](https://github.com/Your-Web-Page/your-web-core/commit/5887d7add853a79adef0c4959a1fd92b095a25a6) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep the map address as plain macro text: the map uses it as a search string and its links are separate buttons, so no inline link needs Lexical.

## 0.21.2

### Patch Changes

- [`fcfc07f`](https://github.com/Your-Web-Page/your-web-core/commit/fcfc07fc298d9e78ac91e3b3d018a715d642da94) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep link-bearing copy rich: footer contact, FAQ answers, card descriptions and the map address retain inline macro links, and custom link URLs stay rich text. The macro text migration now skips all writes when the macros collection cannot be read instead of dropping every inline macro.

## 0.21.1

### Patch Changes

- [`2585bc9`](https://github.com/Your-Web-Page/your-web-core/commit/2585bc9d75dd339271ab22f6d80831cb14d42e1e) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Run the macro text migration before the section link repair so old rich-text link labels are converted before the repair writes whole navigation arrays back to Payload.

## 0.21.0

### Minor Changes

- [`7525374`](https://github.com/Your-Web-Page/your-web-core/commit/7525374438b35590e6c9fa3fcd97048e1d831612) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Use macro-aware text fields for page-builder copy, footer contact and link labels/URLs, and migrate existing Lexical values to `{{macros-key}}` tokens on startup. Genuine long-form content stays in the Lexical editor.

## 0.20.2

### Patch Changes

- [`e13b9d8`](https://github.com/Your-Web-Page/your-web-core/commit/e13b9d8f73b7f2c19f6ca5860c827aecd8621a71) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Reject a group's `taxonomies` entry at config build when the declared
  collection is not registered, instead of failing later in seed status or
  serving a dead admin link. Document the list contract and its first-entry
  search semantics, and keep the post-category cache key and tag in a tested
  helper so a taxonomy rename cannot leave a stale cache entry.

## 0.20.1

### Patch Changes

- [`f091667`](https://github.com/Your-Web-Page/your-web-core/commit/f09166706af9590bdf83ee6b3f1a17b5740c2730) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - The taxonomy collections a group declares in `taxonomies` are now
  authoritative even when the relationship-field walk cannot see them. They
  still feed cache tags, link/card-grid exclusion and seed status, so a deeply
  nested or plugin-added relationship no longer drops the taxonomy from those
  surfaces. The cached post-categories reader also tags itself with the feed
  group's actual taxonomy collection instead of a fixed slug, so renaming or
  replacing categories no longer leaves a stale cache entry.

## 0.20.0

### Minor Changes

- [`0a391e9`](https://github.com/Your-Web-Page/your-web-core/commit/0a391e98c0fe620c66349beba30f6933a11f1b62) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - A group now lists the taxonomy collections its entries reference instead of
  naming a single relationship field:
  
  ```ts
  groupCollection: [
    {
      key: 'projects',
      page: ProjectsPage,
      collection: Projects,
      taxonomies: [ProjectTypes],
    },
  ];
  ```
  
  Core uses the declared order for singular readers (search labels, post
  categories) and the declared set for cache tags, seed wiping and seed status,
  so another relationship earlier in the collection cannot silently become the
  taxonomy. Sites that omit `taxonomies` keep the previous fallback: every named
  relationship on the group collection is treated as a taxonomy. The `taxonomy`
  field added in 0.19.0 is removed.

## 0.19.0

### Minor Changes

- [`2a90d0c`](https://github.com/Your-Web-Page/your-web-core/commit/2a90d0cfc4dfbeabdc02100c654cd3a61c559956) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Content taxonomies are now site-owned. Core keeps `macros`, `media`,
  `form-uploads`, `users`, the generated `settings` global, `navigation`,
  `footer`, its plugin stack, caching, email, media fallbacks and the typed
  content read layer, but no longer ships a content collection.
  `project-types`, `post-categories`, `testimonial-sources` and
  `faq-categories` are declared by the site and passed through
  `defineSite.collections`.
  
  Core also stops shipping the generated `payload-types` entry. The seed
  builders use structural Lexical node types, so core no longer carries a
  schema model for the site's content. `coreTypescript()` now writes Payload's
  generated types to `src/payload-types.ts` in the site, which owns, commits
  and imports them; the site's code imports that file for its collection
  slugs and document shapes.
  
  Core derives taxonomy behavior from the named `relationship` fields each
  declared group collection carries: cache tags and affected pages, search index
  labels and category resolution, seed wiping and seed status. `SeedTotals`,
  `SeedStatus.counts` and `SeedReport` now use the same keys as the site's
  totals: the group key for a section and the collection slug for a taxonomy
  (for example `projects` and `project-types`), never a camelCase alias. Seed
  wiping only touches collections the pack reports in its totals, so a group's
  unrelated related collection is left alone.
  
  A group can declare `taxonomy: '<field>'` to name the relationship that
  stores its taxonomy. When it does, field order cannot change search labels,
  cache tags or seed wiping.
  A site without a declared taxonomy no longer fails at startup: the FAQ reader
  falls back to `groupTitle`, and the startup FAQ-category migration only runs
  when both site collections exist.
  
  Upgrade order: publish this core release first, then update the site's
  dependency and regenerate its admin import map.

## 0.18.0

### Minor Changes

- [#3](https://github.com/Your-Web-Page/your-web-core/pull/3) [`96b37b5`](https://github.com/Your-Web-Page/your-web-core/commit/96b37b5337392757c3bf99143785f0a491145e65) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Give the slug field explicit Auto, Locked and Manual modes. Lock now actually makes the slug read-only (it previously read "Locked" while staying editable), Auto generates the slug from the title and keeps it in sync, and Unlock always drops to Manual so an automatic write can never overwrite what an editor typed. The field also honours the field's own readOnly setting instead of always rendering an editable input, and the helper line states which mode is active.

### Patch Changes

- [#3](https://github.com/Your-Web-Page/your-web-core/pull/3) [`96b37b5`](https://github.com/Your-Web-Page/your-web-core/commit/96b37b5337392757c3bf99143785f0a491145e65) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Restore the macro field's normal vertical spacing. The field rendered its Payload input inside a bare wrapper, which skipped the `field-type` class that carries `margin-bottom: var(--spacing-field)`, so the following field sat flush against it in text and textarea fields alike.

## 0.17.0

### Minor Changes

- [#2](https://github.com/Your-Web-Page/your-web-core/pull/2) [`bbfbb74`](https://github.com/Your-Web-Page/your-web-core/commit/bbfbb74137205f72f31afb3ab6bc2da7b3ab7e54) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Give the macro field a preview toggle: an eye button next to the insert-macro select reveals the whole field with every macro resolved, and names any token no macro answers to. The token chips with hover previews are replaced by that panel, so the resolved text is readable without hovering each chip, and the toggle sits in the same label row for text and textarea fields.

## 0.16.0

### Minor Changes

- [#1](https://github.com/Your-Web-Page/your-web-core/pull/1) [`6529cb4`](https://github.com/Your-Web-Page/your-web-core/commit/6529cb4117a139fe9840b8d05a345c6f789418a5) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Replace the macro field's slash-triggered picker with a Payload `ReactSelect` in the field's label row, so inserting a macro is an explicit "Insert macro" dropdown instead of a hidden shortcut that hijacked every `/` typed into the field. Text and textarea fields no longer intercept keystrokes, so slashes can be typed normally again, and the token chips and hover previews stay.

## 0.15.1

### Patch Changes

- [`f37ac8f`](https://github.com/Your-Web-Page/your-web-core/commit/f37ac8fe6c7114e96f2d76af11bd3fa2e8fca3d4) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Style the macro field with Payload 4 `--color-*` tokens so the slash picker, its options, the macro chips, the insert button and the slug lock badge are solid and readable in both admin themes instead of falling back to transparent backgrounds. A slash escaped as `\/` now stores a literal `/` without leaving the backslash behind, and the picker shows the escape and Esc hints.

## 0.15.0

### Minor Changes

- [`6d4750a`](https://github.com/Your-Web-Page/your-web-core/commit/6d4750a32a9105ad6d5e6035cde1e98317c78efe) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Make the core fully site-driven. Core no longer ships a content model: the five built-in groups, the fixed section-key map and the default content routes are gone, and every section, label, slug and landing page comes from the site's `defineSite({ page, groupCollection })` call. A group opts into the dated surfaces (news sitemap and RSS discovery entry) with `feed: true`, and per-entry pages are inferred from the child collection's `slug` or `title` field. Taxonomy cache tags, link targets, admin section navigation, MCP schema copy, section switches, sitemaps and previews are all derived from that declaration.
  
  Core also finds the admin import map under `app` or `src/app`, so sites no longer spell out `admin.importMap.importMapFile`; `SiteDefinition.admin` is optional, and `payload generate:importmap` writes to the discovered file. Macro cache invalidation, sitemap/`llms.txt` readers and the shared page-layout card grid follow the declared groups, so a site without core's content pack still boots and builds its metadata routes.
  
  `DEFAULT_GROUPS`, `DEFAULT_CONTENT_ROUTES`, `SECTION_PAGE_GLOBALS`, `CONTENT_SECTION_KEYS`, `isPostsSectionEnabled`, `LINK_COLLECTIONS` and `LINK_SECTIONS` are removed. `newsSitemapPath` now returns `string | undefined`, the section-visibility sidebar entry is `{ path, clientProps }`, and Settings no longer reads the legacy `postsEnabled` switch.

## 0.14.8

### Patch Changes

- [`c3bc9d3`](https://github.com/Your-Web-Page/your-web-core/commit/c3bc9d3e8b36b3a05aa5a640f1deabe82bebab1b) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Apply the macro-token caret after React commits the new textarea value, so inserting a macro from the slash picker does not restore the caret against the old text.

## 0.14.7

### Patch Changes

- [`f2b7636`](https://github.com/Your-Web-Page/your-web-core/commit/f2b7636238e3ec019706ec4da8995a5e75036c76) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Read the configured site groups when building the macro cache plan instead of when the module loads. A custom group landing page installed by `defineSite` is now invalidated by a macro edit rather than keeping stale resolved macros.

## 0.14.6

### Patch Changes

- [`42acf9b`](https://github.com/Your-Web-Page/your-web-core/commit/42acf9b0217d970d1603d157372cae0db04f8aa2) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Merge the inline macro block into a site's existing lexical `BlocksFeature`. Appending a second `blocks` feature made Payload keep only the last one, silently dropping site blocks such as `mediaBlock` and `linkBlock` from a macro-aware editor.

## 0.14.5

### Patch Changes

- [`6dcd8c7`](https://github.com/Your-Web-Page/your-web-core/commit/6dcd8c772c810cc43c69919cff5118621637d9ef) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Make the macro picker work in textarea fields by capturing the slash key at the field wrapper, and reject a custom rich-text editor that cannot accept the macro block instead of marking it macro-aware without one. An explicitly empty `groupCollection` now stays empty rather than restoring core's legacy five groups.

## 0.14.4

### Patch Changes

- [`d7454db`](https://github.com/Your-Web-Page/your-web-core/commit/d7454dbfb71872a1e8152ddda31ccb64be7d5aa6) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Stop appending the static Settings config alongside the per-site Settings generated from the declared groups. The duplicate slug made Payload fail at startup with a duplicate Mongoose discriminator named `settings`.

## 0.14.3

### Patch Changes

- [`5ba3282`](https://github.com/Your-Web-Page/your-web-core/commit/5ba3282044b0413169cbf008f7848931053fa089) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep the Payload initialization promise on globalThis. Next can evaluate the CMS client module in more than one server layer during prerendering, and a module-local promise then still initializes Payload twice and re-registers its Mongoose models.

## 0.14.2

### Patch Changes

- [`5b6b353`](https://github.com/Your-Web-Page/your-web-core/commit/5b6b353a1f9fbc11ec7d14b5f86521ced3e3dd24) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Import the shared Payload client statically in the macro cache so its dynamic and static readers cannot load two module instances and initialize Payload twice during prerendering.

## 0.14.1

### Patch Changes

- [`1d18229`](https://github.com/Your-Web-Page/your-web-core/commit/1d182292a4904ae78f1231b0ad4694386dafb24b) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Share one Payload initialization promise between CMS readers and the preview auth check, so a page and its preview gate cannot race into a duplicate Mongoose model registration.

## 0.14.0

### Minor Changes

- [`5791559`](https://github.com/Your-Web-Page/your-web-core/commit/5791559525f1592ba954a4811e5c1516319424f4) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Move Pages, the five content collections and their landing-page globals out of core so each site owns and passes its actual schema. Core now requires both `page` and `groupCollection`, derives section caches and SEO entirely from those declarations, validates macro tokens typed into rich text, and gives macro text fields an explicit insert control.

## 0.13.2

### Patch Changes

- [`9681c04`](https://github.com/Your-Web-Page/your-web-core/commit/9681c04b47c46f060dddd97b88b3da507416dc69) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Count every declared group collection in the seed's search verification, including root-only groups such as testimonials that the search plugin now indexes.

## 0.13.1

### Patch Changes

- [`f0f7416`](https://github.com/Your-Web-Page/your-web-core/commit/f0f7416ab1f94eca9e6d77a93e2f607c18dbaf7a) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Keep existing page slugs valid under the generated singular-slug contract. Pages may still use CMS-owned paths such as `home`, `about`, `privacy` and `sitemap`; only group child collections use the stricter section reserved list.

## 0.13.0

### Minor Changes

- [`71e47b5`](https://github.com/Your-Web-Page/your-web-core/commit/71e47b583d57292a00c3a483b23bc3f834fd5063) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Generate the page and content-group schema from the collection and global configs a site passes to `defineSite`, instead of core owning fixed Pages and section schemas.
  
  - `page` and `groupCollection` accept actual Payload configs; core applies singular-slug contracts and builds Settings, routing, links, SEO, search, redirects, cache plans and seed wiping around them.
  - Settings generates one editable group per declaration, with live reserved-route validation.
  - Core exports its current five groups as presets so existing sites move without content rewrites.
  - Macro-aware fields now validate unknown tokens and stale inline blocks on save, and text/textarea fields get the macro slash picker and hover preview.

## 0.12.1

### Patch Changes

- [`3c34787`](https://github.com/Your-Web-Page/your-web-core/commit/3c34787c75d9708372b0c5efeac95a43ef27062f) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Restore the jobs autoRun worker so scheduled draft publishing runs again. Config tests now also guard the stripped schema: no subscribers collection or social-integration global, and an autoRun queue is always present.

## 0.12.0

### Minor Changes

- [`c44e05f`](https://github.com/Your-Web-Page/your-web-core/commit/c44e05f682ac7108756ba138903ed46af0c6c456) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Remove the hidden email and social provider status fields from Posts and Projects. They were written only by the deleted publishing subsystem, so the schema and generated types now contain no publishing remnants.

## 0.11.0

### Minor Changes

- [`d80ff37`](https://github.com/Your-Web-Page/your-web-core/commit/d80ff379ff57fe16671e749a215be4a5490fa784) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Finish removing publishing leftovers: drop the Posts block subscribe flag, the unused post-image fallback helper, the empty jobs export, and the subscriber/social declarations from the generated types. Documentation and generated types now match the stripped backend.

## 0.10.0

### Minor Changes

- [`ccf1304`](https://github.com/Your-Web-Page/your-web-core/commit/ccf130447f25e7463ae721a480aeb7408f02bf64) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Remove the publishing subsystem, social channel connections and subscriber email so the feature can be rebuilt from a clean schema. Posts and Projects no longer carry publishing tabs or channel status fields; the Social Integration global, Subscribers collection, publishing defaults globals, publishing and social API routes, MCP publishing tools and the site email-renderer hook are gone.

## 0.9.2

### Patch Changes

- [`16ba60f`](https://github.com/Your-Web-Page/your-web-core/commit/16ba60fdfd565c2185740bd88470e47a513fc9a0) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Use group-neutral wording for publishing defaults and their entry-panel links, so a site alias such as Threads or From the Shop is never contradicted by core copy.

## 0.9.1

### Patch Changes

- [`3f1d871`](https://github.com/Your-Web-Page/your-web-core/commit/3f1d87122d4a37a5b5de207cb1b9d519c2881469) Thanks [@abdulmalik813](https://github.com/abdulmalik813)! - Publish through the repository release workflow, so a release no longer
  depends on a pull request the organization does not allow.

## 0.9.0

### Minor Changes

- Give every publishing group its own `publishing-{collection}` defaults page.
  Editors enable the group and each placement separately and set its default
  copy, image and subscriber email; entries still override those values.
- Add the data-driven publishing policy: placements are independent
  destinations, generated site collections carry entry-level overrides, and
  the resolver applies group defaults, entry overrides, per-placement limits
  and the copy chain.
- Add `SiteDefinition.siteCollections` and `createSiteCollection` for
  site-owned public content groups, with generated schema, slugs, SEO,
  redirects and path reservation.
- Export the reusable `linkField` generator so a site collection can expose
  its own link targets.
- Let each site own its email design and region through `emailRenderer` and
  `timeZone`; core keeps delivery mechanics only and has no email layout.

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
