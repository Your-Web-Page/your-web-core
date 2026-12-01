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

These compiled values are the fallback. Every publishing group also gets a
`publishing-{collection}` CMS global under the same admin group, where an editor
can turn the group on or off, enable each placement independently, and edit its
default text and image. The global is authoritative after it is saved. The
Pages are `publishing-posts`, `publishing-projects` and one for every generated
site collection such as `publishing-press`.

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
- `{{macros-key}}` (resolved from the site's Macros global; unknown keys stay literal)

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

## Per-group defaults and email

Social Integration stays the connection and site-wide switch page. Subscriber
email has a site-wide `email.enabled` switch there, but its subject, sender and
HTML belong to the Posts publishing defaults (`publishing-posts` → Email), not
Social Integration. The old hidden Social Integration email fields are read
only once at startup as a compatibility fallback, so an existing site keeps its
copy; the startup migration copies them onto `publishing-posts` without
afterwards overwriting a page that already has a template.

Email values resolve in this order:

1. the values edited in one send from the entry's publish panel;
2. the entry's `publishingOverrides.email`;
3. the group's `publishing-posts` Email defaults;
4. the legacy Social Integration email fields.

A blank value falls through to the next level. The site-wide switch and the
group Email switch must both be on for a send. All sends go to every active
subscriber. Subjects are Handlebars and accept `{{title}}`, `{{excerpt}}`,
`{{publishDate}}` and `{{macros-key}}`; the HTML also accepts the full
subscriber token set and macros.

## Preview and composer

`POST /api/core/publishing/preview` takes `{ collection, id }` for Posts,
Projects or any registered site collection. It authenticates the admin, reloads
the entry, resolves the same policy and image chain, and returns:

- every placement with its final `text`, `imageUrl` and `imageRequired` flag;
- the available title, excerpt, URL and image fields;
- for Posts, the exact subscriber email HTML, subject and sender produced by the
  site's `emailRenderer` (or a clear rendering error).

The admin panel renders one section per placement, each with its own button and
confirmation dialog. There is no publish-all composer: each request includes
exactly one placement and its previewed text, so the server does not re-render a
different default between preview and publish. A placement with no provider
adapter is shown as unavailable instead of falling through to another channel.
Email has its own dialog with editable subject, sender and HTML; it still
renders once inside `PostMailer`, and the preview is a rendered copy of that
same site renderer.

## Collection coverage

`site.collectionPublishing` supplies defaults for the core `posts` and
`projects` collections. A site collection supplies `publishing` on its
`SiteCollectionDefinition`; `createPayloadConfig` registers the definition for
the generic publisher. Generated collections receive a Publishing tab, a
`publishingOverrides` group, hidden provider status fields, and the same
composer panel. Their public entry URL is `{path}/{slug}`; a collection without
`path` cannot be published and says so instead of inventing a URL.

Placements that require an image remain off until an explicit image candidate
exists. Facebook and Instagram feed publishing, LinkedIn feed publishing and
Google updates are wired to the existing adapters. Story placements, Google
photos, and subscriber email for non-Posts groups are policy-enabled but have
no provider path yet; the panel shows them with a clear reason instead of
offering a working button. A site that implements the corresponding adapter
can enable them.

## Current boundary

This module owns the policy, schema fields, text rendering, validation, image
fallback and the read-only preview. It does not call a provider. Keep policy
separate: the composer, preview and publish call must all use the same plan, and
none of them may invent a destination or an image order.
