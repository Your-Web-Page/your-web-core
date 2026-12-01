/** Batch mailer that delivers published post announcements to active subscribers. */

import type { Payload } from 'payload';
import type { Post } from '../../payload-types.js';
import { queryMacroMap } from '../cms/macros.js';
import { getPostEmailRenderer } from '../email/renderer.js';
import {
  isPostEmailEnabled,
  postEmailFrom,
  renderPostEmailSubject,
  type SiteSocialEmail,
} from '../email/settings.js';
import { cleanEmailText } from '../email/text.js';
import { lexicalToPlainText } from '../lexical/text.js';
import { normalizeEmailAddress } from '../site/contact.js';
import { isPostEmailPlacementEnabled } from '../publishing/post-email-policy.js';

/** Summary counts of succeeded and failed subscriber email deliveries. */
export interface PostDelivery {
  failed: number;
  sent: number;
}

/** Sends a published post announcement email to all active subscribers. */
export class PostMailer {
  constructor(
    private readonly payload: Payload,
    private readonly base: string,
  ) {}

  async send(posts: Post): Promise<PostDelivery> {
    const [settings, social] = await Promise.all([
      this.payload.findGlobal({
        slug: 'settings',
        depth: 2,
        overrideAccess: false,
      }),
      this.payload.findGlobal({
        slug: 'social-integration',
        depth: 0,
        overrideAccess: true,
      }),
    ]);
    // Email fields are site-owned; core only knows this structural shape.
    const email = (social as { email?: SiteSocialEmail }).email;
    if (!isPostEmailEnabled(email)) {
      throw new Error(
        'Email publishing is disabled. Enable it in the Social Integration settings before sending.',
      );
    }
    if (!isPostEmailPlacementEnabled(posts)) {
      throw new Error(
        'Email is not enabled for this post in the publishing policy.',
      );
    }
    // Replies go to the site's contact address, which lives in Macros.
    // There is deliberately no environment fallback: a site's address is
    // content, not core configuration.
    const macros = await queryMacroMap(this.payload);
    const replyTo = normalizeEmailAddress(macros.email?.value);
    const from = postEmailFrom(email);
    const subject = renderPostEmailSubject(email, {
      excerpt: cleanEmailText(lexicalToPlainText(posts.excerpt)),
      publishDate: posts.publishDate,
      title: posts.title,
    });
    // The site owns the complete email HTML. Core only supplies the Post data,
    // macros, settings and the editable template, then sends the result.
    const renderEmail = await getPostEmailRenderer()({
      base: this.base,
      macros,
      payload: this.payload,
      post: posts,
      settings,
      template: email?.template || '',
    });

    let sent = 0;
    let failed = 0;
    let lastId: string | undefined;
    let hasNextPage = true;

    while (hasNextPage) {
      const subscribers = await this.payload.find({
        collection: 'subscribers',
        where: {
          and: [
            { status: { equals: 'subscribed' } },
            ...(lastId ? [{ id: { greater_than: lastId } }] : []),
          ],
        },
        limit: 100,
        sort: 'id',
        overrideAccess: true,
        showHiddenFields: true,
      });

      for (const subscriber of subscribers.docs) {
        const current = await this.payload.findByID({
          collection: 'subscribers',
          id: subscriber.id,
          overrideAccess: true,
          showHiddenFields: true,
        });
        if (current.status !== 'subscribed') continue;

        const unsubscribeUrl = `${this.base}/unsubscribe?token=${encodeURIComponent(current.unsubscribeToken)}`;
        const oneClickUrl = `${this.base}/api/core/posts/unsubscribe?token=${encodeURIComponent(current.unsubscribeToken)}`;

        try {
          await this.payload.sendEmail({
            to: current.email,
            ...(from ? { from } : {}),
            ...(replyTo ? { replyTo } : {}),
            subject,
            html: renderEmail(unsubscribeUrl),
            headers: {
              'List-Unsubscribe': `<${oneClickUrl}>`,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            },
          });
          sent += 1;
        } catch (error) {
          failed += 1;
          this.payload.logger.error({ err: error, msg: 'Post email delivery failed.' });
        }

      }

      hasNextPage = subscribers.hasNextPage;
      lastId = subscribers.docs.at(-1)?.id;
    }

    return { failed, sent };
  }
}
