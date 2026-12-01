/** Batch mailer that delivers published post announcements to active subscribers. */

import type { Payload } from 'payload';
import type { Post } from '../../payload-types.js';
import { queryMacroMap } from '../cms/macros.js';
import { getPostEmailRenderer } from '../email/renderer.js';
import {
  isPostEmailEnabled,
  isValidEmailAddress,
  postEmailFrom,
  renderPostEmailSubject,
  type SiteSocialEmail,
} from '../email/settings.js';
import {
  effectiveEmailSettings,
  loadGroupPublishingPolicy,
  type PublishingEmailSettings,
} from '../publishing/defaults.js';
import { cleanEmailText } from '../email/text.js';
import { lexicalToPlainText } from '../lexical/text.js';
import { normalizeEmailAddress } from '../site/contact.js';
import { isPostEmailPlacementEnabled } from '../publishing/post-email-policy.js';

/** Summary counts of succeeded and failed subscriber email deliveries. */
export interface PostDelivery {
  failed: number;
  sent: number;
}

/** One send's editable email values, overriding the group defaults. */
export type PostEmailOverride = PublishingEmailSettings;

/** Sends a published post announcement email to all active subscribers. */
export class PostMailer {
  constructor(
    private readonly payload: Payload,
    private readonly base: string,
  ) {}

  async send(posts: Post, override?: PostEmailOverride): Promise<PostDelivery> {
    const [settings, social, groupPolicy] = await Promise.all([
      this.payload.findGlobal({
        slug: 'settings',
        depth: 2,
        overrideAccess: false,
      }),
      this.payload.findGlobal({
        slug: 'social-integration',
        depth: 0,
        overrideAccess: true,
        showHiddenFields: true,
      }),
      loadGroupPublishingPolicy(this.payload, 'posts'),
    ]);
    // Email fields are site-owned; core only knows this structural shape.
    const legacy = (social as { email?: SiteSocialEmail }).email;
    const storedEmail = (
      posts as Post & {
        publishingOverrides?: { email?: PostEmailOverride | null } | null;
      }
    ).publishingOverrides?.email;
    // A partial one-send override keeps the stored per-entry values it did
    // not name, instead of dropping them on the floor.
    const email = effectiveEmailSettings({
      entry: { ...(storedEmail ?? {}), ...(override ?? {}) },
      group: groupPolicy?.email,
      legacy,
    });
    if (groupPolicy?.enabled === false) {
      throw new Error(
        'Publishing is disabled for Posts. Enable it on the Posts publishing defaults before sending.',
      );
    }
    if (
      (posts as { publishingOverrides?: { enabled?: boolean | null } | null })
        .publishingOverrides?.enabled === false
    ) {
      throw new Error(
        'Publishing is disabled for this post in its publishing overrides.',
      );
    }
    if (!isPostEmailEnabled(legacy) || !email.enabled) {
      throw new Error(
        'Email publishing is disabled. Enable it in Social Integration and the Posts publishing defaults before sending.',
      );
    }
    if (!isPostEmailPlacementEnabled(posts, groupPolicy)) {
      throw new Error(
        'Email is not enabled for this post in the publishing policy.',
      );
    }
    if (!email.template.trim()) {
      throw new Error(
        'The subscriber email HTML is empty. Set it on the Posts publishing defaults or in this send.',
      );
    }
    // Replies go to the site's contact address, which lives in Macros.
    // There is deliberately no environment fallback: a site's address is
    // content, not core configuration.
    const macros = await queryMacroMap(this.payload);
    const replyTo = normalizeEmailAddress(macros.email?.value);
    if (email.fromEmail.trim() && !isValidEmailAddress(email.fromEmail)) {
      throw new Error('The From email address is not valid.');
    }
    const from = postEmailFrom(email);
    const subject = renderPostEmailSubject(
      { ...email, title: email.subject },
      {
        excerpt: cleanEmailText(lexicalToPlainText(posts.excerpt)),
        publishDate: posts.publishDate,
        title: posts.title,
      },
      macros,
    );
    // The site owns the complete email HTML. Core only supplies the Post data,
    // macros, settings and the editable template, then sends the result.
    const renderEmail = await getPostEmailRenderer()({
      base: this.base,
      macros,
      payload: this.payload,
      post: posts,
      settings,
      template: email.template,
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
