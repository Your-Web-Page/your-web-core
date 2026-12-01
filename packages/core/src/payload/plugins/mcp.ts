/** Module for mcp (payload/plugins/mcp.ts). */
import { defineTool, mcpPlugin } from '@payloadcms/plugin-mcp';
import type { CollectionSlug, PayloadRequest } from 'payload';
import { getServerSideURL } from '../../lib/http/get-url.js';
import { PostMailer } from '../../lib/posts/PostMailer.js';
import {
  isSocialPublishChannel,
  loadEntry,
  publishSocialEntry,
} from '../../lib/socials/publish-request.js';
import {
  PUBLISHING_PLACEMENT_IDS,
  isPublishingPlacement,
} from '../../lib/publishing/placements.js';
import { buildSocialStatus } from '../../lib/socials/status.js';
import { getSiteCollectionDefinitions } from '../site-collection-registry.js';

/**
 * Instructions MCP clients read before writing content. Kept in one place so the
 * rules that matter to an agent (required fields, allowed select values, draft
 * status) are stated once instead of inferred from a schema dump.
 */
const DEFAULT_CONTENT_GUIDE = `# Site content rules

Call getConfigInfo, then getCollectionSchema / getGlobalSchema for the collection
or global you are about to touch, and match its fields exactly. Read the site's
published pages for tone and content rules.

Create and update drafts unless the user explicitly asks to publish. Only add
real, approved testimonials. Never expose credentials or secrets.`;

/** Options for the MCP plugin and its content guide. */
interface McpPluginOptions {
  contentGuide?: string;
  serverName?: string;
}

/** createMcpPlugin. *//** createMcpPlugin. */
export function createMcpPlugin(options: McpPluginOptions = {}) {
  const contentGuide = options.contentGuide ?? DEFAULT_CONTENT_GUIDE;
  const publishableCollections = [
    'posts',
    'projects',
    ...getSiteCollectionDefinitions().map((definition) => definition.slug),
  ];
  return mcpPlugin({
    mcp: {
      serverOptions: {
        serverInfo: { name: options.serverName ?? 'Site CMS', version: '1.1.0' },
      },
    },
    collections: {
      pages: {
        description:
          'Website pages: title, slug, SEO, and a layout array of hero/content/cta/cardGrid/testimonials/map/parking/form blocks. Drafts are versioned with autosave.',
      },
      posts: {
        description:
          'Posts: title, excerpt, category, tags, publishDate/isoDate, readTime and lexical rich-text content. Each post can be emailed to subscribers via sendPost, and published to Facebook or Instagram feeds and stories, LinkedIn or Google Business Profile updates via publishToSocial. Pass placement for stories. Drafts and scheduled publish are supported.',
      },
      services: {
        description:
          'Service detail pages: short summary, meta description, intro, overview, what is included, who it is for, and numbered steps. Services do not have a social publishing tab.',
      },
      projects: {
        description:
          'Projects: type (relationship to project-types), tags, role, summary, challenge, approach and outcomes. Each entry can be published to Facebook or Instagram feeds and stories, LinkedIn, Google Business Profile updates, or Google Business photos via publishToSocial. Pass placement for stories or Google (facebook-story, instagram-story, google-updates, google-photos). The Publishing tab in the admin shows each destination status.',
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
          'Social Integration (formerly Social): the site-wide email switch, Meta app plus Facebook and Instagram accounts, LinkedIn, and Google Business Profile credentials. Subscriber email subject, sender and HTML live on the Posts publishing page (publishing-posts). Hidden credentials must never be read back or written through MCP. Use the socialStatus resource for connection state; OAuth connections and secret changes happen in the admin panel.',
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
          'Live list of every page, post, project and registered site collection entry with id, title, slug, status and last-updated timestamp. Use it to find the right document to edit or publish.',
        uri: 'payload://content-index',
        mimeType: 'application/json',
        handler: async ({ req }: { req: PayloadRequest }) => {
          const siteCollections = getSiteCollectionDefinitions();
          const [pages, posts, projects, ...siteCollectionResults] = await Promise.all([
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
                facebookStoryPublishedAt: true,
                instagramPublishedAt: true,
                instagramStoryPublishedAt: true,
                linkedinPublishedAt: true,
                googleProfilePublishedAt: true,
                googleUpdatesPublishedAt: true,
                googlePhotosPublishedAt: true,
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
                facebookStoryPublishedAt: true,
                instagramPublishedAt: true,
                instagramStoryPublishedAt: true,
                linkedinPublishedAt: true,
                googleProfilePublishedAt: true,
                googleUpdatesPublishedAt: true,
                googlePhotosPublishedAt: true,
              },
              overrideAccess: false,
              req,
            }),
            ...siteCollections.map((definition) =>
              req.payload.find({
                collection: definition.slug as CollectionSlug,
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
                  facebookStoryPublishedAt: true,
                  instagramPublishedAt: true,
                  instagramStoryPublishedAt: true,
                  linkedinPublishedAt: true,
                  googleProfilePublishedAt: true,
                  googleUpdatesPublishedAt: true,
                  googlePhotosPublishedAt: true,
                },
                overrideAccess: false,
                req,
              }),
            ),
          ]);

          return {
            contents: [
              {
                uri: 'payload://content-index',
                mimeType: 'application/json',
                text: JSON.stringify(
                  {
                    pages: pages.docs,
                    posts: posts.docs,
                    projects: projects.docs,
                    siteCollections: Object.fromEntries(
                      siteCollections.map((definition, index) => [
                        definition.slug,
                        siteCollectionResults[index]?.docs ?? [],
                      ]),
                    ),
                  },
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

        let result;
        try {
          result = await new PostMailer(req.payload, getServerSideURL()).send(posts);
        } catch (error) {
          return fail(
            error instanceof Error
              ? `Unable to send this Post: ${error.message} Check delivery before retrying.`
              : 'Unable to send this Post. Check delivery before retrying.',
          );
        }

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
                ? `Sent to ${result.sent} subscriber${result.sent === 1 ? '' : 's'}; ${result.failed} deliver${result.failed === 1 ? 'y' : 'ies'} failed.`
                : `Sent to ${result.sent} subscriber${result.sent === 1 ? '' : 's'}.`,
            },
          ],
          isError: result.failed > 0,
        };
      }),

      publishToSocial: defineTool({
        description:
          'Publish a post, project or registered site collection entry to Facebook, Instagram, LinkedIn, or Google Business Profile. The entry must already be published (not a draft) and its placement must be enabled in the publishing policy. The image fallback chain is: entry image → entry SEO image → group default → Settings SEO image → /og-default.jpg. Pass placement for Facebook/Instagram stories. Google Business Profile requires placement: google-updates creates a Local Post and google-photos uploads a business photo. Saves the placement-specific platform postId and timestamp on the document.',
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
              enum: publishableCollections,
              description:
                '"posts", "projects", or a registered site collection slug.',
            },
            channel: {
              type: 'string',
              enum: ['facebook', 'instagram', 'linkedin', 'googleProfile'],
              description:
                '"facebook" or "instagram" for Meta platforms; "linkedin" for LinkedIn; "googleProfile" for Google Business Profile.',
            },
            placement: {
              type: 'string',
              enum: PUBLISHING_PLACEMENT_IDS,
              description:
                'Optional for feeds. Use facebook-story or instagram-story for a Story. Required for Google Business Profile: google-updates for a Local Post, google-photos for a business photo.',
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
        const placement = isPublishingPlacement(input.placement)
          ? input.placement
          : undefined;

        if (channel === 'googleProfile' && !placement) {
          return fail(
            'Google Business Profile requires placement "google-updates" or "google-photos".',
          );
        }

        if (!id) return fail('A document id is required.');
        if (!publishableCollections.includes(collection)) {
          return fail(
            `collection must be ${publishableCollections.map((value) => `"${value}"`).join(', ')}.`,
          );
        }
        if (!isSocialPublishChannel(channel)) {
          return fail('channel must be "facebook", "instagram", "linkedin", or "googleProfile".');
        }

        const base = getServerSideURL();
        if (!base) return fail('NEXT_PUBLIC_SERVER_URL is not configured.');

        try {
          const entry = await loadEntry(req.payload, collection, id, true);
          const result = await publishSocialEntry({
            base,
            channel,
            entry,
            payload: req.payload,
            ...(placement ? { placement } : {}),
          });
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
