# Site-owned fields

A site definition supplies raw Payload fields through `collections`,
`globals`, `siteCollections[].fields` and `blocks`. Reusable field generators
live in core so every site does not rebuild the same editor.

## Link fields

```ts
import { linkField } from '@your-web-page/yourweb-core';

defineSite({
  siteCollections: [
    {
      slug: 'press',
      label: 'Press',
      fields: [
        linkField({
          name: 'pressLink',
          label: 'Related page',
          collections: ['pages', 'press', 'services'],
          sections: [
            { label: 'Press room', value: 'press-room' },
            { label: 'Threads', value: 'threads' },
          ],
        }),
      ],
    },
  ],
});
```

`linkField` provides:

- optional enable checkbox;
- a macro-aware text display label;
- internal, section or custom URL choice;
- a relationship to a configurable collection list;
- configurable section landing-page options;
- a rich custom URL so a Macro block can supply the link, with URL validation.

The defaults are the five core document collections (`pages`, `services`,
`projects`, `posts`) and the five core section values. Pass `collections` and
`sections` to expose the site's own group collections; the site still owns the
corresponding read/route/resolve code, because those URLs are site design.

Resolve a stored link with the site's resolver. Core's `resolveLink` handles the
built-in collections and sections; a custom group collection needs the site's
own resolver or a relationship expanded into a URL before rendering.

