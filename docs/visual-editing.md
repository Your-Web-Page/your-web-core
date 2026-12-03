# Inline block editing in live preview

Payload's live preview shows a draft page in an iframe next to the document
form. Inline editing adds the reverse direction: click a block on the page and
the admin opens that block's own fields in a drawer, bound to the open document
form. Saving there is the document's normal save, so drafts, versions, hooks and
cache invalidation all behave exactly as they do in the admin.

## Site setup

Render the runtime once in the draft preview route:

```tsx
import { VisualEditing } from '@your-web-page/yourweb-core/visual-editor';

<PreviewLivePreview />
<VisualEditing onStandaloneSelect={(selection) => openEditor(selection)} />
```

`VisualEditing` works in two places. Inside the admin's live-preview iframe it
posts selections to the admin bridge. Opened as its own page — the site's
`/preview` route — it calls `onStandaloneSelect` instead, so the site can open
the document's admin editor in a centered popup iframe over the preview. The
reference site does this in `PreviewEditing`, which shows a small loading card
until the admin editor announces it is ready; the admin screen itself is never
shown while the iframe loads.

Wrap each block with `EditableBlock`, passing the page's draft flag so public
HTML never carries editing attributes:

```tsx
import { EditableBlock } from '@your-web-page/yourweb-core/visual-editor';

layout.map((block, index) => (
  <EditableBlock
    key={block.id || index}
    field="layout"
    index={index}
    blockType={block.blockType}
    enabled={draft}
  >
    <RenderedBlock block={block} />
  </EditableBlock>
));
```

`EditableBlock` adds one wrapper element carrying `data-pve-*` attributes, and
only when `enabled` is true: public HTML renders the same markup as before. A
block component that wants a click to open just one field spreads
`fieldEditingAttributes({ name: 'title', label: 'Title' })` on that element.
Hovering outlines the marked field, clicking edits that field, and right-clicking
anywhere in the block opens the whole block.

Collection detail pages mark their document fields the same way. Use
`blockEditingAttributes({ field: 'document', index: 0, blockType: 'posts', label: 'Posts' })`
on the page wrapper, and `fieldEditingAttributes({ name: 'title', label: 'Title' })`
on the title, excerpt, image and body. The bridge renders the collection's root
fields against the open document form, so there is no block row to resolve.

The editor opens as a compact centered panel rather than a full-screen takeover
or a side drawer, and has its own Save button, so a field can be changed and
written without leaving the preview. A published document with publish
permission saves through the publish action; otherwise it saves a draft. The
button reads "Save & publish", "Save draft" or "Save changes" so a live page is
never silently unpublished. Closing a draft-enabled document saves a draft
automatically: the header reports "Saving draft…" and then "Saved draft", and
the preview refetches once the write lands. If the document was already
published, closing then asks whether to publish the saved draft now or keep it
as a draft; it can also return to the editor. Publishing never happens without
that choice. Documents without drafts keep the discard confirmation, because
their save would publish immediately.

The site can pass `enabled={false}` to `VisualEditing` (or to its own preview
wrapper) to turn click-to-edit off without changing the public pages. The
reference site exposes that as an admin global, Site → Live editing, and the
preview's admin toolbar has a Live edit button that writes the same switch
through `api/core/admin/live-editing`, so an editor can turn click-to-edit off
from the preview itself. The toolbar reloads the preview after the change,
because the page renders the switch on the server.

While click-to-edit is active, annotated blocks suppress text selection and
native dragging. A click-drag picks the block instead of painting a selection
across the page; the public site, and a preview with editing switched off, keep
normal text selection.

Escape always closes the block editor, including while the "publish or keep
the draft" question is showing (that closes with the draft kept). In the
admin's live-preview iframe the key press lands in the preview document, so the
preview runtime forwards it to the bridge. The standalone preview reloads the
page after a save so the rendered blocks show the new content without a manual
refresh.

## Permissions

The drawer renders the clicked block's fields with the document's own field
permissions, unwrapped from `blocks[blockType].fields` exactly as Payload's block
rows do. A user who cannot update the block sees read-only inputs, and a field
they cannot read is not rendered at all.

## How the two sides talk

1. The preview posts `{ type: 'ready' }` to its parent admin window.
2. The admin's bridge answers `{ type: 'init' }` for the document it is editing.
   Until then the preview runtime is inert and renders nothing.
3. Clicking a marked block posts `{ type: 'select', selection }` with the blocks
   field (`document` on a detail page), row index, block slug and optional field
   name.
4. The bridge resolves that selection against the document schema
   (`resolveBlockTarget`) and renders the block's fields with Payload's own
   `RenderFields` at `parentPath="layout.3"` and
   `parentSchemaPath="pages.layout.hero"` — the same paths Payload's block rows
   use — inside a compact editor. A `document` selection renders the root
   collection fields at an empty parent path.
5. The bridge posts `{ type: 'active', key }` so the preview can outline the
   block being edited.

When the site preview is opened on its own, there is no parent admin to talk to.
The site builds the document's admin URL and opens it in a centered popup iframe
with `visualEditField`, `visualEditIndex`, `visualEditType` and (for a single
field) `visualEditName`. The bridge reads those params, opens the same editor
immediately, and posts `saved` or `closed` back to the preview page. The page
refreshes after a save. The bridge announces `editor-ready`, then reports the
editor's natural height with `editor-size` so a short field can use a compact
popup and a tall field can grow. When the page asks to close with
`close-request`, the bridge saves a draft when drafts are enabled, posts `saved`
so the preview refetches, and then answers `closed` once the saved status has
painted. Documents without drafts keep the discard guard.

The standalone preview warns before a tab close or reload when the form is
dirty. A browser Back is a same-document navigation, which cannot wait for the
iframe write; Payload's draft autosave covers that path for the draft-enabled
collections this site configures. If the iframe does not answer a close request
within 15 seconds, the preview shows a non-destructive warning with "Keep
waiting" and an explicit "Close anyway" rather than silently discarding the
edit.

Messages are only accepted from the preview window this document opened
(`event.source`) and from an allowed origin, and both sides ignore any message
without the `yourweb-visual-editing` source marker. The preview re-announces
itself until the admin answers, so the bridge mounting after the page (or a
preview reload) still connects. Closing the drawer clears the outline.

## Limits

- Editing is per block (or per marked field) with Payload's native inputs; it
  does not add drag-and-drop, add/remove or inline text typing on the page.
  Moving between fields is a click, and the whole block is a right-click.
- Only collections and globals with live preview get the bridge
  (`createVisualEditorPlugin`).
- Array rows remain whole-array editors: clicking a testimonial or card opens
  the array field, where every row's fields are editable, rather than narrowing
  to that one row.
