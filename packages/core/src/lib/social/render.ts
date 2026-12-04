/**
 * Render a group document through one channel template.
 *
 * Token values are passed to Handlebars as context, never compiled again, so
 * a title containing `{{...}}` cannot become template code. Email HTML escapes
 * token values; plain-text channels opt out of HTML escaping.
 */
import Handlebars from 'handlebars';
import type { Payload } from 'payload';
import { convertLexicalToHTML } from '@payloadcms/richtext-lexical/html';
import type { SiteGroup } from '../../payload/site-runtime.js';
import { queryMacroMap } from '../cms/macros.js';
import { renderEmailMacros, renderEmailMacrosText } from '../email/macros.js';
import { formatEmailDate, formatEmailTime } from '../email/format.js';
import { googlePhotoCategory } from './google-categories.js';
import { escapeHtml } from '../posts/html.js';
import {
  applySamples,
  docTokenPaths,
  emptyDocTokens,
  resolveDocumentForTokens,
  socialDocumentUrl,
  tokensFromFields,
  unknownDocTokens,
  valuesAtPath,
  sampleValue,
  type SocialTokenSchema,
} from './tokens.js';
import { resolveImages } from './images.js';
import { validateRenderedPost } from './validation.js';
import { documentTitle } from './posts.js';
import {
  emailIdentity,
  htmlToPlainText,
  parseRecipients,
  withComplianceFooter,
  isFullHtml,
  wrapEmailDocument,
} from './email-template.js';
import { getSocialSettings } from './settings.js';
import { getSocialSite } from './runtime.js';
import {
  SOCIAL_CHANNEL_BY_KEY,
  type SocialChannelKey,
  type SocialImageSetting,
  type SocialRenderedContent,
  type SocialRenderResult,
  type SocialSiteConfig,
} from './types.js';

Handlebars.registerHelper('now', () => {
  const now = new Date();
  const date = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(now);
  const time = new Intl.DateTimeFormat('en-CA', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(now);
  return `${date} at ${time}`;
});
Handlebars.registerHelper('formatDate', formatEmailDate);
Handlebars.registerHelper('formatTime', formatEmailTime);
Handlebars.registerHelper('eq', (left: unknown, right: unknown) => left === right);
Handlebars.registerHelper('neq', (left: unknown, right: unknown) => left !== right);
Handlebars.registerHelper('and', (...args: unknown[]) => args.slice(0, -1).every(Boolean));
Handlebars.registerHelper('or', (...args: unknown[]) => args.slice(0, -1).some(Boolean));
Handlebars.registerHelper('not', (value: unknown) => !value);
Handlebars.registerHelper('uppercase', (value: unknown) => String(value ?? '').toUpperCase());
Handlebars.registerHelper('lowercase', (value: unknown) => String(value ?? '').toLowerCase());
Handlebars.registerHelper('truncate', (value: unknown, length: unknown) => {
  const text = String(value ?? '');
  const max = Number(length) || 180;
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
});
Handlebars.registerHelper('socialValue', (document: unknown, path: unknown) => {
  if (!document || typeof path !== 'string') return '';
  return sampleValue(valuesAtPath(document, path)[0]);
});
Handlebars.registerHelper('socialJoin', (value: unknown, field: unknown) => {
  const values = Array.isArray(value) ? value : [value];
  return values
    .map((entry) => {
      if (typeof field === 'string' && entry && typeof entry === 'object') {
        return sampleValue((entry as Record<string, unknown>)[field]);
      }
      return sampleValue(entry);
    })
    .filter(Boolean)
    .join(' · ');
});

/** Render one template string. */
export function renderSocialString(
  template: string,
  context: Record<string, unknown>,
  mode: 'text' | 'html',
  macros: Record<string, unknown>,
): { value: string; error?: string } {
  if (!template) return { value: '' };
  const withMacros =
    mode === 'html'
      ? renderEmailMacros(template, macros as never)
      : renderEmailMacrosText(template, macros as never);
  try {
    return {
      value: Handlebars.compile(withMacros, {
        noEscape: mode === 'text',
        strict: false,
      })(context),
    };
  } catch (error) {
    return {
      value: '',
      error: error instanceof Error ? error.message : 'The template could not be rendered.',
    };
  }
}

/** Unknown macro names in a template. */
function unknownMacros(template: string, macros: Record<string, unknown>): string[] {
  const unknown = new Set<string>();
  for (const match of template.matchAll(/\{\{\s*macros-([a-z0-9][a-z0-9_-]*)(?:\.url)?\s*\}\}/gi)) {
    const key = match[1].toLowerCase();
    if (!(key in macros)) unknown.add(`{{macros-${key}}}`);
  }
  return [...unknown];
}

/** The first non-empty value among candidate paths. */
function firstValue(
  document: Record<string, unknown>,
  paths: string[],
): string {
  for (const path of paths) {
    const value = sampleValue(valuesAtPath(document, path)[0]);
    if (value) return value;
  }
  return '';
}

/** The core email body used when a channel has no HTML template. */
export function defaultEmailBody(args: {
  document: Record<string, unknown>;
  groupLabel: string;
  image?: { url?: string; alt?: string };
  url: string;
}): string {
  const title = documentTitle(args.document, '');
  // A root `content` can be a plain string or the document's rich-text field.
  // Only those forms are a body; a `content` tab object is handled below.
  const rootContent = args.document.content as unknown;
  const rootBody =
    typeof rootContent === 'string'
      ? rootContent
      : rootContent && typeof rootContent === 'object' && 'root' in rootContent
        ? sampleValue(rootContent)
        : '';
  // Site collections usually keep their copy inside a named tab, so check the
  // common nested paths as well as the root fields.
  const body = rootBody || firstValue(args.document, [
    'excerpt',
    'short',
    'summary',
    'answer',
    'quote',
    'review',
    'message',
    'intro',
    'content.excerpt',
    'content.short',
    'content.summary',
    'content.answer',
    'content.quote',
    'content.review',
    'content.message',
    'content.intro',
    'content.description',
    'content.body',
    'content.content',
  ]);
  const image = args.image?.url
    ? `<img src="${escapeHtml(args.image.url)}" alt="${escapeHtml(args.image.alt ?? '')}" style="display:block;width:100%;max-width:592px;height:auto;border:0;margin:0 0 22px;" />`
    : '';
  return `<tr><td style="padding:34px 24px 10px;font-family:Arial,Helvetica,sans-serif;color:#222;">
    <p style="margin:0 0 8px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#8a596a;">${escapeHtml(args.groupLabel)}</p>
    <h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:34px;line-height:1.1;font-weight:400;color:#3a0b1e;">${escapeHtml(title || args.groupLabel)}</h1>
    ${image}
    <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#4b2a39;white-space:pre-wrap;">${escapeHtml(body)}</p>
    ${args.url ? `<p style="margin:22px 0 0;"><a href="${escapeHtml(args.url)}" style="display:inline-block;background:#4a0b23;color:#fff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;padding:14px 22px;border-radius:2px;">Read more</a></p>` : ''}
  </td></tr>`;
}

/** Render one channel for one document. */
export async function renderSocialPost(args: {
  payload: Payload;
  group: SiteGroup;
  document: Record<string, unknown>;
  channel: SocialChannelKey;
  template: Record<string, unknown>;
  origin: string;
  site?: SocialSiteConfig;
}): Promise<SocialRenderResult & { resolvedDocument?: Record<string, unknown>; schema?: SocialTokenSchema }> {
  const { payload, group, document, channel, template, origin } = args;
  const site = args.site ?? getSocialSite();
  const collection = payload.collections[group.collectionSlug]?.config;
  const fields =
    collection?.fields ?? group.collection?.fields ?? [];
  const schema = applySamples(tokensFromFields(fields as unknown[]), document);
  const macros = await queryMacroMap(payload).catch(() => ({}));
  const macrosRecord = macros as Record<string, unknown>;
  const url = await socialDocumentUrl(payload, group, document, origin);
  const resolvedDocument = resolveDocumentForTokens({
    document,
    fields: fields as unknown[],
    url,
    origin,
  });

  // Only the fields this channel actually reads are checked and passed to
  // Handlebars for warnings. A leftover field from an older template (a story
  // text saved before stories became image-only, for example) must not produce
  // warnings about content that is never published.
  const templateFields = new Set<string>([
    ...SOCIAL_CHANNEL_BY_KEY[channel].textFields,
    ...(channel === 'facebookPost' || channel === 'linkedinFeed' ? ['link'] : []),
    ...(channel === 'googleUpdate' ? ['ctaType', 'ctaUrl'] : []),
    ...(channel === 'googlePhoto' ? ['category'] : []),
    ...(channel === 'email'
      ? ['fromName', 'fromAddress', 'replyTo', 'to', 'cc', 'bcc']
      : []),
  ]);
  const templateStrings = Object.entries(template)
    .filter(([key, value]) => templateFields.has(key) && typeof value === 'string')
    .map(([, value]) => value as string);
  const warnings: string[] = [];
  const errors: string[] = [];
  for (const value of templateStrings) {
    const unknown = unknownDocTokens(value, schema);
    if (unknown.length) {
      warnings.push(`Unknown document token${unknown.length === 1 ? '' : 's'}: ${unknown.map((path) => `{{doc.${path}}}`).join(', ')}`);
    }
    const macroWarnings = unknownMacros(value, macrosRecord);
    if (macroWarnings.length) {
      warnings.push(`Unknown macro${macroWarnings.length === 1 ? '' : 's'}: ${macroWarnings.join(', ')}`);
    }
  }
  const usedPaths = [...new Set(templateStrings.flatMap((value) => docTokenPaths(value)))];
  const empty = emptyDocTokens(resolvedDocument, schema, usedPaths);
  if (empty.length) {
    warnings.push(`Empty for this item: ${empty.slice(0, 12).map((path) => `{{doc.${path}}}`).join(', ')}${empty.length > 12 ? '…' : ''}`);
  }

  const imageSetting =
    template.image && typeof template.image === 'object'
      ? (template.image as SocialImageSetting)
      : // Automatic is the documented default; a template saved before the image
        // setting existed still gets the item's image.
        ({ source: 'auto' } satisfies SocialImageSetting);
  const resolvedImages = await resolveImages({
    payload,
    group,
    document,
    setting: imageSetting,
    channel,
    origin,
  });
  const images = resolvedImages.images;
  const image = images[0]
    ? {
        url: images[0].url,
        providerUrl: images[0].providerUrl ?? images[0].url,
        alt: images[0].alt,
        width: images[0].width,
        height: images[0].height,
        mimeType: images[0].mimeType,
        source: images[0].source,
      }
    : undefined;
  // The image choice controls whether the message has an image. The Email
  // checkbox only adds a resized copy as an attachment; it never removes the
  // inline image, so a template saved before the checkbox existed keeps it.
  const includeImages = template.includeImages === true;

  const context = {
    doc: resolvedDocument,
    image,
    site: {
      url: origin,
      brand: site?.email?.brand ?? '',
    },
    group: {
      key: group.key,
      label: group.label,
      pluralLabel: group.pluralLabel,
      singularLabel: group.singularLabel,
    },
    now: new Date().toISOString(),
  };

  const renderText = (name: string): string => {
    const value = template[name];
    if (typeof value !== 'string') return '';
    return renderSocialString(value, context, 'text', macrosRecord).value;
  };
  const renderHtml = (name: string): string => {
    const value = template[name];
    if (typeof value !== 'string') return '';
    return renderSocialString(value, context, 'html', macrosRecord).value;
  };

  const rendered: SocialRenderedContent = {};
  switch (channel) {
    case 'facebookPost':
      rendered.heading = renderText('heading');
      rendered.body = renderText('body');
      rendered.link = renderText('link');
      break;
    case 'instagramPost':
      rendered.caption = renderText('caption');
      rendered.hashtags = renderText('hashtags');
      break;
    case 'googleUpdate':
      rendered.summary = renderText('summary');
      rendered.ctaType = renderText('ctaType') || 'NONE';
      rendered.ctaUrl = renderText('ctaUrl');
      break;
    case 'googlePhoto':
      rendered.category = googlePhotoCategory(renderText('category'));
      break;
    case 'linkedinFeed':
      rendered.commentary = renderText('commentary');
      rendered.link = renderText('link');
      break;
    case 'email': {
      const settings = await getSocialSettings(payload, site);
      const identity = emailIdentity(site, settings.email);
      if (!identity.postalAddress.trim()) {
        errors.push('Set the mailing address for marketing email in Settings (CASL).');
      }
      const messageType = String(template.messageType ?? 'html');
      let html = '';
      if (messageType === 'rich_text' && template.richText) {
        try {
          html = convertLexicalToHTML({ data: template.richText as never });
        } catch {
          errors.push('The rich-text email could not be rendered.');
        }
      } else {
        html =
          renderHtml('html') ||
          (site?.email?.defaultTemplate
            ? renderSocialString(site.email.defaultTemplate, context, 'html', macrosRecord).value
            : '') ||
          defaultEmailBody({
            document: resolvedDocument,
            groupLabel: group.label,
            image,
            url,
          });
      }

      rendered.subject = renderText('subject');
      rendered.previewText = renderText('previewText');
      // Sender identity supports document tokens too, with the saved Settings
      // values as the fallback. Recipients are deliberately not tokenised.
      // A blank rendered template falls back to Settings; the raw template is
      // never used, so an unresolved `{{token}}` cannot become a sender.
      rendered.fromName = renderText('fromName') || identity.fromName;
      rendered.fromAddress = renderText('fromAddress') || identity.fromAddress;
      rendered.replyTo = renderText('replyTo') || identity.replyTo;
      rendered.recipients =
        parseRecipients(template.to).length > 0
          ? parseRecipients(template.to)
          : identity.recipients;
      rendered.cc = parseRecipients(template.cc);
      rendered.bcc = parseRecipients(template.bcc);
      rendered.consentBasis = String(template.consentBasis ?? '');
      // Stored with the row so publishing can re-check compliance even for a
      // draft created before a Settings value changed.
      rendered.postalAddress = identity.postalAddress;
      rendered.includeImages = includeImages;

      // Wrap first: the compliance row must land in the final document. A site
      // wrapper can return a full document of its own, and injecting the row
      // before wrapping would leave it outside that document's table.
      // A template that is already a complete document owns its <html>/<body>;
      // wrapping it again would create invalid nested email.
      const body = html;
      const wrapped = isFullHtml(body)
        ? body
        : wrapEmailDocument({
            title: rendered.subject || group.label,
            preheader: rendered.previewText ?? '',
            body,
            groupLabel: group.label,
            url,
            imageUrl: image?.url,
            site,
          });
      const previewRecipient = rendered.recipients[0] ?? '';
      rendered.complianceBrand = identity.brand || rendered.fromName;
      if (previewRecipient) {
        html = withComplianceFooter({
          html: wrapped,
          brand: rendered.complianceBrand,
          postalAddress: identity.postalAddress,
          consentBasis: rendered.consentBasis,
          origin,
          recipient: previewRecipient,
          ...(isFullHtml(body) ? {} : { anchor: body }),
        });
      } else {
        html = wrapped;
      }
      rendered.html = html;
      const textTemplate = template.text;
      const customText = typeof textTemplate === 'string' && Boolean(textTemplate.trim());
      // A custom text part has no compliance footer of its own; the sender adds
      // one per recipient. An auto-generated part is rebuilt per recipient from
      // that recipient's personalized HTML, so its unsubscribe link is theirs.
      rendered.plainTextCustom = customText;
      rendered.plainText = customText
        ? renderText('text')
        : htmlToPlainText(rendered.html);
      break;
    }
  }

  if (!resolvedImages.source && resolvedImages.warnings.length) {
    warnings.push(...resolvedImages.warnings);
  }

  const validation = validateRenderedPost({ channel, rendered, images });
  errors.push(...validation.errors);
  warnings.push(...validation.warnings);

  // The subject is what the template field is called on the Email tab.
  if (channel === 'email' && !rendered.subject) {
    errors.push('Email needs a subject.');
  }

  return {
    channel,
    rendered,
    images,
    ...(resolvedImages.source ? { imageSource: resolvedImages.source } : {}),
    counts: validation.counts,
    warnings: [...new Set(warnings)],
    errors: [...new Set(errors)],
    resolvedDocument,
    schema,
  };
}

