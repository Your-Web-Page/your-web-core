/**
 * Site-owned email renderer contract.
 *
 * Core owns delivery and the subscriber query, but it does not know how a
 * site's email looks. A site supplies the complete HTML renderer through
 * `SiteDefinition.emailRenderer`; core calls it and sends the result.
 */
import type { Payload } from 'payload';
import type { Post, Setting } from '../../payload-types.js';
import type { MacroMap } from '../macros/macros.js';

/** Everything a site needs to render one post announcement email. */
export interface PostEmailRenderArgs {
  base: string;
  macros: MacroMap;
  payload: Payload;
  post: Post;
  settings: Setting;
  template: string;
}

/** A rendered email: call with the subscriber's unsubscribe URL to get HTML. */
export type RenderedPostEmail = (unsubscribeUrl: string) => string;

/** A site implementation that turns a Post and its template into email HTML. */
export type PostEmailRenderer = (
  args: PostEmailRenderArgs,
) => Promise<RenderedPostEmail>;

let renderer: PostEmailRenderer | undefined;

/** Register the site's renderer during config creation. */
export function configurePostEmailRenderer(
  value?: PostEmailRenderer | null,
): void {
  renderer = value ?? undefined;
}

/** The registered site renderer. Sending fails clearly when none is supplied. */
export function getPostEmailRenderer(): PostEmailRenderer {
  if (!renderer) {
    throw new Error(
      'No post email renderer is configured. Supply `emailRenderer` in the site definition.',
    );
  }
  return renderer;
}
