/** Module for post email (lib/posts/PostEmail.ts). */
import type { Payload } from 'payload';
import type { Post, Setting } from '../../payload-types.js';
import type { MacroMap } from '../macros/macros.js';
import { contentRoutes, sectionPath } from '../routing/content-routes.js';
import { resolvePostImage } from '../media/post-image.js';
import { cleanEmailHtml, cleanEmailText } from '../email/text.js';
import { lexicalToPlainText } from '../lexical/text.js';
import { escapeHtml, safeUrl } from './html.js';
import { renderPostContent } from './content.js';
import {
  buildSectionEmailTokens,
  renderSubscriberEmailHtml,
  type SectionEmailToken,
  type SubscriberEmailTokens,
} from './template.js';

/** Arguments for constructing a `PostEmail` instance. */
type CreatePostEmailArgs = {
  base: string;
  macros: MacroMap;
  posts: Post;
  payload: Payload;
  settings: Setting;
  template: string;
};

/** Pre-rendered fields and metadata used to populate a subscriber email template. */
type PostEmailParts = {
  articleUrl: string;
  contentHtml: string;
  excerpt: string;
  heroAlt: string;
  heroUrl: string;
  macros: MacroMap;
  publishDate: string;
  sectionTokens: Record<SectionEmailToken, string>;
  template: string;
  title: string;
};

/** Builds and formats subscriber announcement emails for a published post. */
export class PostEmail {
  private constructor(private readonly parts: PostEmailParts) {}

  static async create({
    base,
    macros,
    posts,
    payload,
    settings,
    template: rawTemplate,
  }: CreatePostEmailArgs): Promise<PostEmail> {
    const routes = contentRoutes(settings);
    const articleUrl = `${base}${sectionPath('posts', routes, posts.slug)}`;
    const contentHtml = cleanEmailHtml(
      await renderPostContent({
        articleUrl,
        base,
        posts,
        payload,
        routes,
      }),
    );
    const heroImage = resolvePostImage({ base, posts, settings });
    const resolvedHeroUrl = safeUrl(heroImage.url, base);
    const heroUrl =
      resolvedHeroUrl && resolvedHeroUrl !== base
        ? resolvedHeroUrl
        : `${base}/og-default.jpg`;
    const heroAlt = escapeHtml(heroImage.alt || cleanEmailText(posts.title));
    const template = rawTemplate.trim();

    if (!template) {
      throw new Error(
        'The subscriber email HTML is missing. Re-seed the site or add the email template in Social → Email.',
      );
    }

    return new PostEmail({
      articleUrl,
      contentHtml,
      excerpt: escapeHtml(cleanEmailText(lexicalToPlainText(posts.excerpt))),
      heroAlt,
      heroUrl: escapeHtml(heroUrl),
      macros,
      publishDate: escapeHtml(cleanEmailText(posts.publishDate)),
      sectionTokens: buildSectionEmailTokens(routes),
      template,
      title: escapeHtml(cleanEmailText(posts.title)),
    });
  }

  render(unsubscribeUrl: string): string {
    const {
      articleUrl,
      contentHtml,
      excerpt,
      heroAlt,
      heroUrl,
      macros,
      publishDate,
      sectionTokens,
      template,
      title,
    } = this.parts;
    const href = escapeHtml(articleUrl);
    const optOut = escapeHtml(unsubscribeUrl);
    const escapedSectionTokens = Object.fromEntries(
      Object.entries(sectionTokens).map(([name, value]) => [name, escapeHtml(value)]),
    ) as Record<SectionEmailToken, string>;
    const tokens: SubscriberEmailTokens = {
      articleUrl: href,
      content: contentHtml,
      excerpt,
      heroAlt,
      heroUrl,
      ...escapedSectionTokens,
      publishDate,
      title,
      unsubscribeUrl: optOut,
    };

    return renderSubscriberEmailHtml(template, tokens, macros);
  }
}
