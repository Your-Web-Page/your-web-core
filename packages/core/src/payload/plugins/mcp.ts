/** Module for mcp (payload/plugins/mcp.ts). */
import { defineTool, mcpPlugin } from '@payloadcms/plugin-mcp';
import type { PayloadRequest } from 'payload';
import { getServerSideURL } from '../../lib/http/get-url.js';
import { PostMailer } from '../../lib/posts/PostMailer.js';
import {
  isSocialPublishChannel,
  loadEntry,
  publishSocialEntry,
} from '../../lib/socials/publish-request.js';
import { buildSocialStatus } from '../../lib/socials/status.js';

/**
 * Instructions MCP clients read before writing content. Kept in one place so the
 * rules that matter to an agent (required fields, allowed select values, draft
 * status) are stated once instead of inferred from a schema dump.
 */
const contentGuide = `# yourseamstress.ca content rules

Call getConfigInfo, then getCollectionSchema / getGlobalSchema for the collection
or global you are about to touch, and match its fields exactly.

## Tool call shapes
- createDocuments: { slug, documents: [{ data: { ...fields } }] }. The array is
  required even for a single document, and each entry wraps its fields in data.
  The result carries the new ids in structuredContent.docs: [{ id, index }].
- updateDocument: { slug, id, data: { ...fields } }.
- deleteDocuments: { slug, id } to remove one document, or { slug, where } to
  remove several. There is no ids array.
- findDocuments: { slug, where, limit, page, sort, select, draft }. The collection
  argument is called slug, not collection.
- Upload collections take file beside data.
- Every collection and global has full CRUD: findDocuments, countDocuments,
  createDocuments, updateDocument, deleteDocuments, plus findGlobal and
  updateGlobal for globals. Only delete when the user asked for it: deleting
  removes the document from the public site.

## Slugs
Send slug yourself when creating: the auto-slug hook runs after MCP validates,
so omitting it fails with "data.slug: Invalid input". Lowercase words joined by
hyphens. Pages support nested paths such as about/team; Post slugs are flat.

## Pages (collection: pages)
- title: required.
- layout: required array of blocks. Block keys are prefixed with the block slug,
  for example layout[0].blockType = "hero".
- Available blocks: hero, content, cta, cardGrid, testimonials, map, parking,
  form.
- map: optional eyebrow and heading; address (a Lexical field that can call the
  address macro), latitude, longitude, Google/Apple Maps URLs and their button
  labels all live on the block. Add it where the map should appear, and delete it
  to remove the section.
- parking: optional eyebrow, heading and intro; and locations as an array of
  { name, latitude, longitude, note }. Each location is numbered in the list and
  links to Google and Apple Maps. The section renders a fixed map that cannot
  be panned or zoomed, so use one row per parking area.
- hero: title required; eyebrow, highlight, lead optional; primaryLink and
  secondaryLink are link groups; facts is an array of { text }. Editorial copy
  fields in page blocks are Lexical rich text.
- content: content is lexical rich text; columns is "one" or "two". Use this for
  legal and policy pages too (privacy, terms, accessibility) instead of a
  separate block.
- cta: title required; eyebrow, text, primaryLink, secondaryLink optional.
- cardGrid: source is required. Use services, projects, faqs, testimonials,
  process or custom. For Posts, pass the stored source value "posts".
  When source is "custom", fill cards with
  { eyebrow, title (required), description, link, number }. limit defaults to 6.
  For a collection source, selectedServices, selectedProjects, selectedPosts,
  selectedFaqs and selectedTestimonials take an ordered array of document ids;
  leave the matching field empty to show everything up to the limit. Only
  approved testimonials render.
- testimonials: eyebrow, heading, limit.
- form: form is a required relationship to the forms collection - look the id up
  with findDocuments on forms first; do not invent one.
- Pages are versioned with drafts: save with _status "draft" and let a human
  publish. Never set _status to "published" unless explicitly asked to publish.

## Section landing pages (globals)
Projects, Posts, Services, Testimonials and FAQs each have a landing-page global:
projects-page, posts-page, services-page, testimonials-page and faqs-page. They
use the same layout blocks as Pages. Their public URL, label, singular/plural
labels and visibility come from Settings → Sections (contentRoutes), not from
the global. Use findGlobal/updateGlobal on those slugs, and remember that a
section switched off returns 404 and is hidden from navigation, footer, search,
feeds, sitemaps and llms.txt.

## Posts (collection: posts)
All of these are required except image and slug:
- title, excerpt (Lexical rich text), category, tags (array of { tag }), publishDate
  (human-readable text, e.g. "March 4, 2026"), isoDate (YYYY-MM-DD),
  readTime (number, at least 1), content (lexical rich text).
- category is a relationship to the post-categories collection: call
  findDocuments on post-categories first and pass the category document id.
  To add a new category, create it there (title is required, slug is generated)
  and then use its id.
- image is an optional upload relationship to media.
- Sending (email): call sendPost; only for a published Post; refuses a second
  send unless resend is true. Never call it unless the user explicitly asks.
- Social publishing: call publishToSocial. This pushes the post to Facebook,
  Instagram, LinkedIn, or Google Business Profile. The post must be published
  first.
  - Facebook and Instagram: the post image (or SEO image, then Settings SEO
    image, then /og-default.jpg) is uploaded as a photo with a caption built
    from the title and excerpt. Each platform records its own postId and
    publishedAt on the document (facebookPostId, facebookPublishedAt,
    instagramPostId, instagramPublishedAt).
  - LinkedIn: published as a company-page update (with uploaded image when
    available, or article link share) and records linkedinPostId and
    linkedinPublishedAt.
  - Google Business Profile: published as a Local Post update (topicType:
    STANDARD) with a LEARN_MORE call-to-action pointing to the post URL.
    Records googleProfilePostId and googleProfilePublishedAt.

## Projects (collection: projects)
Projects: type (relationship to project-types), tags, role, summary,
challenge, approach, outcomes. Each entry has an image field.
- Social publishing: call publishToSocial with collection "projects".
  - Facebook and Instagram: the project image is uploaded as a photo.
  - LinkedIn: published as a company-page update with the project image and
    link. Records linkedinPostId and linkedinPublishedAt.
  - Google Business Profile: the image is uploaded to the business photos
    (POST /v4/{location}/media with mediaFormat PHOTO) rather than as a Local
    Post. Records googleProfilePostId and googleProfilePublishedAt.
- The Publishing tab in the admin panel shows channel status and a
  publish button for each connected platform. Clicking it calls
  POST /api/socials/publish with { id, collection: "projects", channel }.

## Services, FAQs, testimonials
- services: title, short, intro, overview[], included[], forWho[],
  steps[{ title, description }] are all required. short, overview,
  included, forWho and step copy are Lexical rich text. Services do not have
  a Publishing tab; they are not posted to social media directly.
- faqs: keyId (unique string), category (relationship to faq-categories),
  question and answer required. Look up or create a faq-categories entry first.
- testimonials: keyId (unique), quote (Lexical rich text), authorName, source,
  location required, approved checkbox. source is a required relationship to the
  testimonial-sources collection: look the source id up with findDocuments on
  testimonial-sources first. Never write a testimonial that is not a real,
  client-approved quote, and leave approved false unless you were told the client
  gave written permission.
- testimonial-sources: name (unique) and sortOrder. Add Google, Facebook,
  Instagram, Yelp, or another review source here. Only sources used by at least
  one approved testimonial appear as public tabs.

## Social publishing — how it works
The endpoint is POST /api/socials/publish with a JSON body:
  { id: "<document id>", collection: "posts" | "projects", channel: "facebook" | "instagram" | "linkedin" | "googleProfile" }

The endpoint:
1. Authenticates the caller (session cookie or Authorization header).
2. Loads the Social Integration global to read credentials for the requested channel.
3. Resolves the entry image using this fallback chain:
   entry.image → entry meta.image → Settings meta.image → /og-default.jpg
4. Fetches that image, checks its size and MIME type.
5. Calls the appropriate platform API.
6. Saves the returned postId and timestamp on the document.

### Facebook
- Requires Social Integration › Meta › Facebook: enabled + accessToken + accountId.
- Calls POST https://graph.facebook.com/v27.0/{pageId}/photos as a multipart
  upload with the image bytes, caption (title + excerpt + site URL), and
  published=true. Transient Graph and network failures are retried with
  bounded backoff; a permanent error is returned immediately.
- Returns post_id (or id), stored as facebookPostId.

### Instagram
- Requires Social Integration › Meta › Instagram: enabled + accessToken + accountId.
- Two-step: POST .../media to create a container, then POST .../media_publish
  to publish it. Polls the container for up to 60 seconds until FINISHED. A
  container that reports ERROR or EXPIRED is recreated once before the publish
  fails.
- The image URL must be publicly reachable (not localhost). In development,
  use a tunnel (e.g. ngrok) so Instagram can fetch the image.
- Non-JPEG media assets (PNG, WebP, etc.), files over 8 MB, or images outside
  4:5–1.91:1 are automatically converted to JPEG via
  /api/socials/instagram-image?id=<mediaId> when NEXT_PUBLIC_SERVER_URL is public.
- Transient container-creation failures are retried with bounded backoff.
- Returns { id } stored as instagramPostId.

### LinkedIn
- Requires Social Integration › LinkedIn: enabled + accessToken + accountId (company page ID).
- If an image is resolved, registers and uploads the image via the LinkedIn Assets
  API (POST /v2/assets?action=registerUpload) and publishes a public ugcPosts
  company-page update (POST /v2/ugcPosts); otherwise falls back to an ARTICLE
  or text share.
- Returns the post URN/ID stored as linkedinPostId.

### Google Business Profile
- Requires Social Integration › Google Profile: enabled + accountId (location name in
  "accounts/{id}/locations/{id}" format) + accessToken + refreshToken.
- Access tokens expire in 1 hour; the publish flow refreshes automatically
  using the refreshToken and clientId/clientSecret stored in the global.
- Posts: calls POST /v4/{location}/localPosts with topicType STANDARD,
  an optional media photo, and a LEARN_MORE callToAction pointing to the post URL.
- Projects: calls POST /v4/{location}/media with mediaFormat PHOTO
  and sourceUrl — this adds the image to the business photos rather than creating
  a Local Post.

## Receiving data — Social status API
GET /api/socials/status (authenticated) returns:
  {
    email: { configured: boolean },
    facebook: { connected, enabled, accountName },
    instagram: { connected, enabled, accountName },
    linkedin: { connected, enabled, accountName },
    googleProfile: { connected, enabled, accountName }
  }
The PublishingPanel in the admin panel calls this on mount and shows a
per-channel indicator. "connected" means the channel is enabled and has a
valid accessToken and accountId set.

## Connecting channels (not via MCP)
Meta (Facebook and Instagram) uses an OAuth 2.0 flow:
  GET /api/socials/meta/{facebook|instagram}/connect  → redirects to Facebook
  GET /api/socials/meta/{facebook|instagram}/callback → exchanges code, saves tokens
LinkedIn uses an OAuth 2.0 flow:
  GET /api/socials/linkedin/connect  → redirects to LinkedIn
  GET /api/socials/linkedin/callback → exchanges code, saves member token & profile
Do not attempt to connect social channels through MCP or the publishToSocial tool;
direct the user to Social Integration in the admin panel instead
(/admin/globals/social-integration).
Google Business Profile uses OAuth:
  GET /api/socials/google/connect  → redirects to Google
  GET /api/socials/google/callback → exchanges the code and refreshes the token
Tokens can also be pasted manually into Social Integration.

## Link groups
- type is required: "internal" or "external".
- internal: relationship to pages, services, projects or Posts - pass the
  document id. external: url is a Lexical field; enter a full URL or a value
  starting with /, mailto: or tel, or insert a Macro block to use its link URL.
- label is optional (falls back to the linked document title); newTab is boolean.

## Global and macros
- settings: brand, domain, location (city, province, provinceCode, country,
  countryCode, summary) and legal (entity, tradeNameStatement, copyrightHolder)
  are required. priceRange, streetNumber, streetAddress, postalCode, social links
  and areaServed are optional. Location and legal values feed JSON-LD, so keep
  them exact. Map address, pin and Google/Apple links live on the page's map block.
- macros: reusable inline values. Each macro has a title, a unique key, a value,
  and an optional link { url, newTab }. Phone, email, address and hours are the
  standard contact macros; change a macro once to update every page that uses it.
  A macro cannot be deleted while any page, entry or global still references it.
  Use a macro's link only for a URL starting with https://, http://, mailto:,
  tel: or /.
- navigation and footer drive the public chrome on every page; change them only
  when asked, because an edit is site-wide. Navigation.ctaLink is the header
  button (also shown at the end of the mobile menu) and uses the same link group
  as any other page or entry link.
- social-integration is the **Social Integration** global at
  /admin/globals/social-integration. It holds subscriber-email settings and
  templates, plus the Meta (Facebook and Instagram), LinkedIn and Google
  Business Profile credentials. Credentials are hidden fields: never ask for,
  print or write them through MCP. Read payload://social-status for connection
  state, and send the user to the admin panel for OAuth and secret changes.

## SEO and social metadata
Pages, services, projects, Posts and testimonials all have a meta group from
the SEO plugin: { title, description, image }. image is an upload relationship to
media and becomes the OpenGraph and Twitter image (1200x630). Most documents have
an empty meta today, so their social tags fall back to the visible title and a
default image. Fill title (~50-60 characters) and description (~140-160).
The same meta.image is used as the social-publish image when no content image
is attached. The fallback chain is: entry image → entry meta.image →
Settings meta.image → /og-default.jpg.

## URLs
- pages: /{slug}, nested slugs allowed
- services: /{services-slug}/{slug} (the Services slug is in Settings)
- projects: /{projects-slug}/{slug} (the Projects slug is in Settings)
- Posts: /{posts-slug}/{slug} (the Posts slug is in Settings)
- testimonials: /{testimonials-slug} (the Testimonials landing page; quotes have no detail URL)
Prefix with the site origin. The SEO plugin derives the canonical URL the same way. A section switched off in Settings returns 404 and its navigation/footer links are hidden.

## Media uploads
Chat clients (such as ChatGPT and Claude) vary in how they handle images.
Choose the first method that applies — do not fall back to a later one if an
earlier one is available, and never invent or redraw image bytes from vision alone.

1. **Upload from a URL — use this first (\`uploadMediaFromUrl\`):**
   Call \`uploadMediaFromUrl\` with \`{ url, alt }\`. The server fetches the image
   itself, so the URL does not need to be pre-approved. Use this whenever you
   have a direct \`https://\` link to the image — including chat attachment URLs
   from ChatGPT, Claude, DALL-E, or any other hosted source.

2. **Hosted image URL via createDocuments (fallback if uploadMediaFromUrl fails):**
   Call \`createDocuments\` on \`media\` with:
   \`{ slug: "media", documents: [{ data: { alt }, file: { source: "externalURL", url } }] }\`.
   This routes through Payload's allowList; prefer \`uploadMediaFromUrl\` instead.

3. **Direct base64 upload (\`uploadMedia\`):**
   Use only when the client has the file bytes (for example via a local file tool or
   code interpreter) and \`uploadMediaFromUrl\` is not possible. Pass
   \`{ filename, mimeType, data, alt }\`. Raw base64 bytes are preferred (a
   \`data:...;base64,\` prefix is also stripped automatically if included).
   If the client cannot extract base64 from a chat attachment or the base64
   string exceeds the client's tool-call size limit, do not retry with broken
   base64 — ask the user to provide a public URL or upload the image in the
   Payload admin panel (\`Media\`) and give you the document id.

Rules for all uploads:
- \`alt\` is required and must be real, descriptive alt text, not the filename.
- Once uploaded, link the returned \`media.id\` to \`image\` or \`meta.image\` on the
  Post, Project, Page, or Settings global.

## Caching and publishing
Successful creates, updates, deletes, macro edits and global saves invalidate the
Next.js cache automatically: affected detail pages, listing pages, section
sitemaps, /sitemap.xml, /sitemap, /feed.xml, /llms.txt and /robots.txt.
Do not call a cache endpoint after a write. Publishing a draft or changing
Settings likewise refreshes every affected public surface. Draft saves do not
change public HTML; publish with _status "published" only when asked.

## House style
Canadian spelling (colour, centre, organisation), plain language, no exclamation
marks, sentence case headings. Do not invent statistics, clients or quotes.`;

/** createMcpPlugin. */
export function createMcpPlugin() {
  return mcpPlugin({
    mcp: {
      serverOptions: {
        serverInfo: { name: 'yourseamstress.ca CMS', version: '1.1.0' },
      },
    },
    collections: {
      pages: {
        description:
          'Website pages: title, slug, SEO, and a layout array of hero/content/cta/cardGrid/testimonials/map/parking/form blocks. Drafts are versioned with autosave.',
      },
      posts: {
        description:
          'Posts: title, excerpt, category, tags, publishDate/isoDate, readTime and lexical rich-text content. Each post can be emailed to subscribers via sendPost, and published to Facebook, Instagram, LinkedIn or Google Business Profile via publishToSocial. Drafts and scheduled publish are supported.',
      },
      services: {
        description:
          'Service detail pages: short summary, meta description, intro, overview, what is included, who it is for, and numbered steps. Services do not have a social publishing tab.',
      },
      projects: {
        description:
          'Projects: type (relationship to project-types), tags, role, summary, challenge, approach and outcomes. Each entry can be published to Facebook, Instagram, LinkedIn or the Google Business photos via publishToSocial. The Publishing tab in the admin shows channel status.',
      },
      'project-types': {
        description:
          'Project types: title, slug and sortOrder. Projects reference a type; add rows here to extend the type filter on the Projects page.',
      },
      macros: {
        description:
          'Reusable inline values: title, unique key, value and optional link { url, newTab }. Contact details live here; a macro is protected from deletion while content references it.',
      },
      faqs: {
        description:
          'FAQ entries with a unique keyId, a category relationship, question, answer and a featuredOnHome flag. Feeds the FAQ section page and FAQPage JSON-LD.',
      },
      'faq-categories': {
        description:
          'FAQ topics with a unique title, slug and sortOrder. The FAQ page renders one accordion per category in this order.',
      },
      testimonials: {
        description:
          'Client quotes. Only entries with approved checked appear publicly; never invent quotes. source is a relationship to testimonial-sources.',
      },
      'testimonial-sources': {
        description:
          'Review sources such as Google, Facebook, Instagram and Yelp, with a sortOrder that controls the public tab order.',
      },
      media: {
        description:
          'Image library with required alt text and optional licence metadata. ' +
          'Three upload paths: ' +
          '(1) uploadMediaFromUrl — preferred for any https:// URL including ChatGPT/Claude attachments; ' +
          '(2) uploadMedia with base64 bytes when only file bytes are available; ' +
          '(3) createDocuments with file { source: "externalURL", url } for pre-approved domains. ' +
          'If all fail, ask the user for a URL or an admin upload. ' +
          'Social publishing reads images from this collection via the entry image → SEO image → Settings SEO image → /og-default.jpg fallback chain.',
      },
      'post-categories': {
        description:
          'Post categories: title, slug and sortOrder. Posts reference a category; add rows here to extend the category filter on the Posts page.',
      },
      subscribers: {
        description:
          'Post subscribers: email, status (subscribed or unsubscribed) and a hidden unsubscribe token. Only add an email address the user has given you. The sendPost tool emails every subscriber with status "subscribed".',
      },
      users: {
        description:
          'CMS users who can sign in to the admin panel. Creating one needs an email and password; treat every user as an administrator.',
      },
      forms: {
        description:
          'Form definitions used by the form block on pages: title, fields (including upload and time blocks), notification emails (each email row has includeAttachments to attach uploaded files, plus messageType "rich_text" or "html") and confirmation behaviour. Create or edit a form here, then reference its id from a page block.',
      },
    },
    globals: {
      settings: {
        description:
          'Site-wide settings: brand, structured location, price range, legal entity and social profiles, plus contentRoutes (enabled, label, singularLabel, pluralLabel and slug) for Projects, Posts, Services, Testimonials and FAQs. Contact details and the displayed postal address live in Macros; the map address, pin and Google/Apple links live on each page\'s map block. The SEO meta image here is the last-resort fallback for social publishing when neither the entry image nor its SEO image is set. These values feed the Organization JSON-LD.',
      },
      'projects-page': {
        description:
          'Projects section landing page: the same page layout blocks and SEO fields as Pages. The public URL, labels and on/off switch come from Settings → Sections → Projects.',
      },
      'posts-page': {
        description:
          'Posts section landing page: the same page layout blocks and SEO fields as Pages. The public URL, labels and on/off switch come from Settings → Sections → Posts.',
      },
      'services-page': {
        description:
          'Services section landing page: the same page layout blocks and SEO fields as Pages. The public URL, labels and on/off switch come from Settings → Sections → Services.',
      },
      'testimonials-page': {
        description:
          'Testimonials section landing page: the same page layout blocks and SEO fields as Pages. Only approved testimonials render. The public URL, labels and on/off switch come from Settings → Sections → Testimonials.',
      },
      'faqs-page': {
        description:
          'FAQs section landing page: the same page layout blocks and SEO fields as Pages, including FAQPage JSON-LD. The public URL, labels and on/off switch come from Settings → Sections → FAQs.',
      },
      navigation: {
        description:
          'Header navigation: items with links, optional dropdown children and dropdown copy. ctaLink is the header call-to-action button shown on every page.',
      },
      footer: {
        description:
          'Footer tagline, contact rich text, link columns and the small bottom links (Accessibility, Sitemap) shown on every page.',
      },
      'social-integration': {
        description:
          'Social Integration (formerly Social): subscriber-email settings and template, Meta app plus Facebook and Instagram accounts, LinkedIn, and Google Business Profile credentials. Hidden credentials must never be read back or written through MCP. Use the socialStatus resource for connection state; OAuth connections and secret changes happen in the admin panel.',
      },
    },
    resources: {
      contentGuide: {
        title: 'Content model, social publishing, and house rules',
        description:
          'Read before creating or editing anything: required fields per collection, allowed select values, draft rules, how Facebook/Instagram/LinkedIn/Google Business Profile publishing works, how the email send flow works, and tone.',
        uri: 'payload://content-guide',
        mimeType: 'text/markdown',
        handler: () => ({
          contents: [{ uri: 'payload://content-guide', text: contentGuide }],
        }),
      },
      contentIndex: {
        title: 'Index of pages, Posts, and Projects',
        description:
          'Live list of every page, post and project with id, title, slug, status and last-updated timestamp. Use it to find the right document to edit or publish.',
        uri: 'payload://content-index',
        mimeType: 'application/json',
        handler: async ({ req }: { req: PayloadRequest }) => {
          const [pages, posts, projects] = await Promise.all([
            req.payload.find({
              collection: 'pages',
              limit: 200,
              depth: 0,
              draft: true,
              sort: '-updatedAt',
              select: { title: true, slug: true, _status: true, updatedAt: true },
              overrideAccess: false,
              req,
            }),
            req.payload.find({
              collection: 'posts',
              limit: 200,
              depth: 0,
              draft: true,
              sort: '-updatedAt',
              select: {
                title: true,
                slug: true,
                _status: true,
                updatedAt: true,
                lastSentAt: true,
                facebookPublishedAt: true,
                instagramPublishedAt: true,
                linkedinPublishedAt: true,
                googleProfilePublishedAt: true,
              },
              overrideAccess: false,
              req,
            }),
            req.payload.find({
              collection: 'projects',
              limit: 200,
              depth: 0,
              draft: true,
              sort: '-updatedAt',
              select: {
                title: true,
                slug: true,
                _status: true,
                updatedAt: true,
                facebookPublishedAt: true,
                instagramPublishedAt: true,
                linkedinPublishedAt: true,
                googleProfilePublishedAt: true,
              },
              overrideAccess: false,
              req,
            }),
          ]);

          return {
            contents: [
              {
                uri: 'payload://content-index',
                mimeType: 'application/json',
                text: JSON.stringify(
                  { pages: pages.docs, posts: posts.docs, projects: projects.docs },
                  null,
                  2,
                ),
              },
            ],
          };
        },
      },
      socialStatus: {
        title: 'Social channel connection status',
        description:
          'Live status of every social publishing channel: Facebook, Instagram, LinkedIn, Google Business Profile and email. Shows whether each channel is connected and which account is active.',
        uri: 'payload://social-status',
        mimeType: 'application/json',
        handler: async ({ req }: { req: PayloadRequest }) => {
          const social = await req.payload
            .findGlobal({ slug: 'social-integration', depth: 0, overrideAccess: true, showHiddenFields: true })
            .catch(() => null);

          return {
            contents: [
              {
                uri: 'payload://social-status',
                mimeType: 'application/json',
                text: JSON.stringify(
                  buildSocialStatus(social, Boolean(process.env.SMTP_HOST)),
                  null,
                  2,
                ),
              },
            ],
          };
        },
      },
    },
    tools: {
      uploadMediaFromUrl: defineTool({
        description:
          'Fetch an image from any https:// URL and upload it to the media collection. ' +
          'Use this as the FIRST option when you have a direct image URL (from a chat attachment, ' +
          'a generated image, or any hosted file). The server fetches the image bytes itself, so ' +
          'the URL does not need to be on a pre-approved list. ' +
          'Falls back to uploadMedia (base64) only if you cannot supply a URL.',
        annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
        input: {
          type: 'object',
          properties: {
            url: {
              type: 'string',
              description: 'The full https:// URL of the image to fetch and upload.',
            },
            filename: {
              type: 'string',
              description:
                'Optional filename to store (e.g. "hero.jpg"). Inferred from the URL if omitted.',
            },
            alt: {
              type: 'string',
              description: 'Accurate, concise alt text describing the image.',
            },
          },
          required: ['url', 'alt'],
          additionalProperties: false,
        },
      }).handler(async ({ input, req, authorizedMCP }) => {
        const fail = (text: string) => ({ content: [{ type: 'text' as const, text }], isError: true });

        const rawUrl = typeof input.url === 'string' ? input.url.trim() : '';
        const alt = typeof input.alt === 'string' ? input.alt.trim() : '';
        const givenFilename = typeof input.filename === 'string' ? input.filename.trim() : '';

        if (!rawUrl) return fail('A URL is required.');
        if (!/^https:\/\//i.test(rawUrl)) return fail('Only https:// URLs are supported.');
        if (!alt) return fail('Alt text is required and must describe the image.');

        let parsed: URL;
        try {
          parsed = new URL(rawUrl);
        } catch {
          return fail(`The URL "${rawUrl}" is not valid.`);
        }

        // Derive a sensible filename: prefer what the caller provided, then
        // the last path segment, then a timestamped fallback.
        const pathSegment = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
        const filename = givenFilename || (pathSegment.includes('.') ? pathSegment : `upload-${Date.now()}.jpg`);

        let res: Response;
        try {
          res = await fetch(rawUrl, {
            headers: { Accept: 'image/*' },
            // Keep a reasonable timeout — Next.js uses the global fetch which
            // respects the signal option in Node 18+.
            signal: AbortSignal.timeout(30_000),
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          return fail(`Could not fetch the image: ${msg}`);
        }

        if (!res.ok) {
          return fail(`The image URL returned HTTP ${res.status}. Make sure the URL is publicly accessible.`);
        }

        const contentType = res.headers.get('content-type') ?? '';
        const mimeType = contentType.split(';')[0].trim();
        if (!mimeType.startsWith('image/')) {
          return fail(`The URL returned "${mimeType}" which is not an image. Provide a direct image URL.`);
        }

        let buffer: Buffer;
        try {
          buffer = Buffer.from(await res.arrayBuffer());
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          return fail(`Failed to read image data: ${msg}`);
        }

        if (buffer.length === 0) return fail('The fetched image was empty.');

        const maxFileSize = req.payload.config.upload.limits?.fileSize;
        if (maxFileSize !== undefined && Number.isFinite(maxFileSize) && buffer.length > maxFileSize) {
          return fail(`The image (${buffer.length} bytes) exceeds the upload limit of ${maxFileSize} bytes.`);
        }

        const media = await req.payload.create({
          collection: 'media',
          data: { alt },
          file: { name: filename, data: buffer, mimetype: mimeType, size: buffer.length },
          overrideAccess: authorizedMCP.overrideAccess,
          req,
          depth: 0,
        });

        return {
          content: [
            {
              type: 'text' as const,
              text: `Fetched and uploaded "${filename}" as media document ${media.id}.`,
            },
          ],
          structuredContent: { id: media.id, filename: media.filename, alt: media.alt },
        };
      }),

      uploadMedia: defineTool({
        description:
          'Upload an image directly to the media collection from base64-encoded bytes. Use this when the client has raw file bytes and cannot send an HTTP PUT request. If the client cannot read raw bytes from a chat attachment or the base64 string is too large for a tool call, use createDocuments with file { source: "externalURL", url } instead, or ask the user to upload in the admin panel.',
        annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: false },
        input: {
          type: 'object',
          properties: {
            filename: { type: 'string', description: 'The image filename, including its extension.' },
            mimeType: { type: 'string', description: 'The image MIME type, for example image/png.' },
            data: {
              type: 'string',
              description:
                'Base64-encoded image bytes. Raw base64 is preferred; a data:image/...;base64, prefix is stripped if present.',
            },
            alt: { type: 'string', description: 'Accurate, concise alt text describing the image.' },
          },
          required: ['filename', 'mimeType', 'data', 'alt'],
          additionalProperties: false,
        },
      }).handler(async ({ input, req, authorizedMCP }) => {
        const fail = (text: string) => ({
          content: [{ type: 'text' as const, text }],
          isError: true,
        });
        const filename = typeof input.filename === 'string' ? input.filename.trim() : '';
        const mimeType = typeof input.mimeType === 'string' ? input.mimeType.trim() : '';
        const alt = typeof input.alt === 'string' ? input.alt.trim() : '';
        const rawData = typeof input.data === 'string' ? input.data.trim() : '';
        const withoutPrefix = rawData.replace(/^data:[^;,]+;base64,/i, '');
        const encodedData = withoutPrefix.replace(/\s/g, '');

        if (!filename) return fail('An image filename is required.');
        if (!alt) return fail('Alt text is required.');
        if (!/^image\/[!#$%&'*+.^`|~\w-]+$/i.test(mimeType)) {
          return fail('mimeType must be an image MIME type, for example image/png.');
        }
        if (
          !encodedData ||
          !/^[a-z0-9+/]*={0,2}$/i.test(encodedData) ||
          encodedData.length % 4 === 1 ||
          (encodedData.endsWith('=') && encodedData.length % 4 !== 0)
        ) {
          return fail('data must contain valid base64-encoded image bytes without a data URL prefix.');
        }

        const paddingLength = encodedData.endsWith('==') ? 2 : encodedData.endsWith('=') ? 1 : 0;
        const decodedSize = Math.floor((encodedData.length * 3) / 4) - paddingLength;
        if (decodedSize === 0) return fail('The image data cannot be empty.');
        const maxFileSize = req.payload.config.upload.limits?.fileSize;
        if (maxFileSize !== undefined && Number.isFinite(maxFileSize) && decodedSize > maxFileSize) {
          return fail(`The image exceeds the ${maxFileSize} byte upload limit.`);
        }

        const data = Buffer.from(encodedData, 'base64');
        if (
          data.length !== decodedSize ||
          data.toString('base64').replace(/=+$/, '') !== encodedData.replace(/=+$/, '')
        ) {
          return fail('data must contain valid base64-encoded image bytes.');
        }

        const media = await req.payload.create({
          collection: 'media',
          data: { alt },
          file: { name: filename, data, mimetype: mimeType, size: data.length },
          overrideAccess: authorizedMCP.overrideAccess,
          req,
          depth: 0,
        });

        return {
          content: [
            {
              type: 'text' as const,
              text: `Uploaded image "${filename}" as media document ${media.id}.`,
            },
          ],
          structuredContent: { id: media.id, filename: media.filename, alt: media.alt },
        };
      }),

      sendPost: defineTool({
        description:
          'Email one published Post (Thread) to every subscriber with status "subscribed". This sends real email that cannot be recalled: call it only when the user explicitly asks to send this specific Post. It refuses drafts, refuses a second send unless resend is true, and stamps lastSentAt on success.',
        annotations: { destructiveHint: true, idempotentHint: false, openWorldHint: false },
        input: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'The Post document id.' },
            resend: {
              type: 'boolean',
              description:
                'Send again even though lastSentAt is already set. Only when the user explicitly asks to resend.',
            },
          },
          required: ['id'],
          additionalProperties: false,
        },
      }).handler(async ({ input, req }) => {
        const fail = (text: string) => ({ content: [{ type: 'text' as const, text }], isError: true });
        const id = typeof input.id === 'string' ? input.id.trim() : '';
        if (!id) return fail('A Post id is required.');

        const posts = await req.payload
          .findByID({
            collection: 'posts',
            id,
            depth: 2,
            draft: false,
            overrideAccess: false,
            req,
          })
          .catch(() => null);

        if (!posts) return fail(`No Post found with id ${id}.`);
        if (posts._status !== 'published') {
          return fail('This Post is still a draft. Publish it before sending.');
        }
        if (posts.lastSentAt && input.resend !== true) {
          return fail(
            `Already sent on ${new Date(posts.lastSentAt).toUTCString()}. Pass resend: true only if the user asked to send it again.`,
          );
        }
        if (!process.env.SMTP_HOST) {
          return fail('No email provider is configured (SMTP_HOST).');
        }

        const result = await new PostMailer(req.payload, getServerSideURL()).send(posts);

        if (result.sent > 0) {
          await req.payload.update({
            collection: 'posts',
            id,
            data: { lastSentAt: new Date().toISOString() },
            overrideAccess: true,
            depth: 0,
          });
        }

        if (result.sent === 0) {
          return fail(
            `Nothing was sent: no subscribers have status "subscribed"${result.failed ? `, and ${result.failed} deliveries failed` : ''}. No email went out and lastSentAt was not stamped. Add or re-subscribe a subscriber, then call sendPost again.`,
          );
        }

        return {
          content: [
            {
              type: 'text' as const,
              text: result.failed
                ? `Sent to ${result.sent} subscribers; ${result.failed} deliveries failed.`
                : `Sent to ${result.sent} subscribers.`,
            },
          ],
          isError: result.failed > 0,
        };
      }),

      publishToSocial: defineTool({
        description:
          'Publish a post or project to Facebook, Instagram, LinkedIn, or Google Business Profile. The entry must already be published (not a draft). The image fallback chain is: entry image → entry SEO image → Settings SEO image → /og-default.jpg. For projects on Google Business Profile, the image is added to the business photos rather than creating a Local Post. Saves the platform postId and timestamp on the document.',
        annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
        input: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'The document id of the post or project to publish.',
            },
            collection: {
              type: 'string',
              enum: ['posts', 'projects'],
              description:
                '"posts" to publish a post; "projects" to publish a project.',
            },
            channel: {
              type: 'string',
              enum: ['facebook', 'instagram', 'linkedin', 'googleProfile'],
              description:
                '"facebook" or "instagram" for Meta platforms; "linkedin" for LinkedIn; "googleProfile" for Google Business Profile.',
            },
          },
          required: ['id', 'collection', 'channel'],
          additionalProperties: false,
        },
      }).handler(async ({ input, req }) => {
        const fail = (text: string) => ({ content: [{ type: 'text' as const, text }], isError: true });

        const id = typeof input.id === 'string' ? input.id.trim() : '';
        const collection = input.collection as string;
        const channel = input.channel as string;

        if (!id) return fail('A document id is required.');
        if (collection !== 'posts' && collection !== 'projects') {
          return fail('collection must be "posts" or "projects".');
        }
        if (!isSocialPublishChannel(channel)) {
          return fail('channel must be "facebook", "instagram", "linkedin", or "googleProfile".');
        }

        const base = getServerSideURL();
        if (!base) return fail('NEXT_PUBLIC_SERVER_URL is not configured.');

        try {
          const entry = await loadEntry(req.payload, collection as 'posts' | 'projects', id);
          const result = await publishSocialEntry({ base, channel, entry, payload: req.payload });
          return {
            content: [{ type: 'text' as const, text: result.message }],
            structuredContent: result,
          };
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : 'An unexpected error occurred during publishing.';
          return fail(message);
        }
      }),
    },
  });
}
