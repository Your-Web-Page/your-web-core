# Group publishing policy

Group collections are site-owned public content groups such as Posts, Projects,
Testimonials, FAQs, Services or any future group. A group can opt into
publishing, but every destination is a separate **placement**. A placement is
not a channel boolean: Facebook feed and Facebook story are independent, and
Google updates and Google photos cannot be collapsed into "images on/off".

## Placements

| Placement | Channel | Image | Max copy |
| --- | --- | --- | --- |
| `facebook-feed` | Facebook | optional | 63,206 |
| `facebook-story` | Facebook | required | 63,206 |
| `instagram-feed` | Instagram | required | 2,200 |
| `instagram-story` | Instagram | required | 2,200 |
| `google-updates` | Google Business Profile | optional | 1,500 |
| `google-photos` | Google Business Profile | required | 1,500 |
| `linkedin-feed` | LinkedIn | optional | 3,000 |
| `email-feed` | Email | optional | 250,000 |

Import `PUBLISHING_PLACEMENTS`, `PUBLISHING_PLACEMENT_IDS` or
`isPublishingPlacement` from the package root. Unknown placement ids fail before
Payload builds the schema.

## Group definition

```ts
defineSite({
  siteCollections: [
    {
      slug: 'press',
      label: 'Press',
      path: '/press',
      publishing: {
        enabled: true,
        // Used after the entry image and its SEO image, before Settings.
        defaultImage: null,
        placements: {
          'facebook-feed': {
            enabled: true,
            text: '{{title}}\n\n{{excerpt}}\n\n{{url}}',
          },
          'google-updates': { enabled: true },
          'google-photos': { enabled: true },
          'email-feed': {
            enabled: true,
            text: '{{title}}\n\n{{excerpt}}\n\nRead it: {{url}}',
          },
        },
      },
    },
  ],
});
```

Omitting a placement leaves it off. `enabled: false` on the group suppresses
every placement regardless of entry overrides.

`createSiteCollection` appends a `publishingOverrides` group to the generated
collection:

- `publishingOverrides.enabled` — entry master switch. Defaults to true.
- `publishingOverrides.placements[]` — one row per placement with `placement`,
  `enabled`, `text` and a custom `image` upload.

The row can enable a placement the group left off, disable one the group
enabled, replace its copy, or use a different image. A duplicate placement row
is rejected by the resolver so the effective plan is never ambiguous.

## Text

Text is Handlebars with HTML escaping off (these are captions, not markup).
Available values:

- `{{title}}`
- `{{excerpt}}`
- `{{url}}`
- `{{imageUrl}}`

The default copy is `{{title}}\n\n{{excerpt}}\n\n{{url}}`. Extra blank lines are
collapsed, the result is trimmed, and it is cut to the placement's limit.
A broken template throws a `PublishingPolicyError` instead of publishing an
empty caption.

## Image fallback

`resolvePublishingImage` walks the chain and accepts an optional predicate so a
provider can reject a candidate and continue:

1. the placement's custom image;
2. the entry image;
3. the entry SEO image;
4. the group's `defaultImage`;
5. the Settings image;
6. `/og-default.jpg`.

This is the same `SocialImage` shape used by existing social publishing.
`resolveEntryImage` gained optional `selectedImage` and `defaultImage` inputs;
existing callers keep their current behaviour.

## Resolving a plan

```ts
const plan = resolvePublishingPolicy({
  base: 'https://example.com',
  content: { excerpt, title, url, image, metaImage, settingsImage: settings.meta?.image },
  group: pressDefinition.publishing,
  entry: doc.publishingOverrides,
  settings,
});

const enabled = plan.placements.filter((placement) => placement.enabled);
```

Pass `base` and `settings` when resolving a plan for preview: the plan's
`image` then goes through the same full chain as the publisher. Without them,
`image` is the last explicit candidate (placement, entry, SEO, group or
Settings image).

A placement whose catalog entry requires an image is disabled when that chain
has no explicit image; `imageRequired` records the rule for the composer. This
prevents a story, Instagram or Google photo destination from being offered
without a usable image.

## Current boundary

This module owns the policy, schema fields, text rendering, validation and image
fallback. It does not call a provider. The existing Facebook, Instagram, Google
and LinkedIn adapters still publish Posts and Projects; point them at a
resolved placement plan when the generic group publisher is wired in. Keeping
policy separate is deliberate: the composer, preview and eventual publish call
must all use the same plan, and none of them may invent a destination or an
image order.
