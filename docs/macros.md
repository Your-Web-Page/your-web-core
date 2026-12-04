# Macros

Macros are named values that sites reuse across CMS content. Core owns the
macro collection, token parsing, admin field, save validation and the cache
invalidation contract. A site supplies its macro values and decides which
surfaces use them.

## Two storage forms

| Form | Use | Example |
| --- | --- | --- |
| Token | Macro-aware text and textarea fields | `{{macros-site-name}}` |
| Inline Macro block | Lexical rich text | A macro block whose `macro` field is the document id |

Both forms resolve to the macro's `value` at render time. A token cannot carry a
link; a Macro block can use the macro's configured link.

A rich-text body should use a Macro block, not a raw Handlebars token in a text
node. `@your-web-page/yourweb-core/lib/macros` exposes the parser and renderer
used by the read layer; site migrations can use the same regex contract when
upgrading legacy text nodes.

## Canonical keys

Core does not enforce a fixed set of keys. Sites normally define stable,
semantic keys such as `site-name`, `legal-name`, `phone`, `email`, `address`
and `hours`. The macro's `key` is the identifier used by tokens; the document
`id` is what inline blocks store.

Do not create two keys for the same concept. Rename or migrate the old key
instead of leaving a second macro that can drift.

## Save validation

`validateMacroRichText` and `validateMacroTokens` validate a save before it is
committed. A reference is accepted in any of these shapes:

- a macro id string or number;
- `{ id, key }` from a populated read;
- `{ relationTo: 'macros', value }` from the admin form;
- a `value`-only wrapper left by an intermediate form state.

The macro index is cached once per request. If a key or id is missing, core
re-reads the committed macro collection without joining the save transaction
before it returns an error. This prevents a macro committed by another request
from being reported as missing because a field validator saw an older snapshot.

The error names every missing token and reports the number of missing macro
blocks, so the editor can create the macro or remove the reference. Do not
convert that error into a warning: saving a token whose macro does not exist
would render raw Handlebars on the public site.

## Admin field

`MacroTextField` is the stamp for macro-aware text and textarea fields. It:

- renders the resolved preview;
- lists macros from the collection;
- reloads on focus, visibility and menu open;
- uses `cache: 'no-store'` and ignores stale responses.

The macro collection and `MacroTextField` are the shared admin pieces for other
site fields. The text field stores the token form; the inline Macro block stores
the document id.

## Cache invalidation

Macro values are embedded in every page that resolves them, including section
globals such as navigation and footer. A macro write therefore uses the global
revalidation plan, not only a macro collection tag.

`packages/core/src/cache/cms-cache.ts`:

- clears macro-dependent tags and every route in the plan;
- runs the immediate revalidation and schedules passes after 1s and 5s;
- replaces pending timers when a newer save arrives;
- keeps the passes bounded and non-blocking.

Settings writes use the same global path because section URLs and names can be
stored as macro tokens. Reads made during `next build` or startup migrations do
not emit revalidation errors; runtime edits revalidate against the running
server.

## Testing

Macro tests live in `packages/core/test/macro-validation.test.ts` and the cache
policy tests in `packages/core/test/cache-policy.test.ts`. Cover:

- a valid id, populated reference and relationship wrapper;
- a token that exists and one that does not;
- a stale first read followed by a successful fresh read;
- macro and Settings writes clearing every dependent path.

Run:

```bash
pnpm typecheck
pnpm test
pnpm build
```

A core change that affects a deployed site needs a changeset. Until a release is
published, a site may use a pinned pnpm patch; that patch must stay reproducible
and be removed once the released core contains the fix.
