/**
 * A minimal page layout for core's tests.
 *
 * The real page layout is site-owned; core only needs a valid blocks field to
 * exercise the page/group contracts and link rebasing.
 */
import type { Field } from 'payload';

export const fixturePageLayout: Field = {
  name: 'layout',
  type: 'blocks',
  required: true,
  blocks: [
    {
      slug: 'content',
      fields: [{ name: 'body', type: 'textarea' }],
    },
  ],
};
