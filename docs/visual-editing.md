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
<VisualEditing />
```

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
block component that wants a click to open just one field can spread
`fieldEditingAttributes({ name: 'title' })` on that element instead.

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
   field, row index, block slug and optional field name.
4. The bridge resolves that selection against the document schema
   (`resolveBlockTarget`) and renders the block's fields with Payload's own
   `RenderFields` at `parentPath="layout.3"` and
   `parentSchemaPath="pages.layout.hero"` — the same paths Payload's block rows
   use — inside a `Drawer`.
5. The bridge posts `{ type: 'active', key }` so the preview can outline the
   block being edited.

Messages are only accepted from the preview window this document opened
(`event.source`) and from an allowed origin, and both sides ignore any message
without the `yourweb-visual-editing` source marker. The preview re-announces
itself until the admin answers, so the bridge mounting after the page (or a
preview reload) still connects. Closing the drawer clears the outline.

## Limits

- Editing is per block (or per marked field) with Payload's native inputs; it
  does not add drag-and-drop, add/remove or inline text typing on the page.
- Only collections and globals with live preview get the bridge
  (`createVisualEditorPlugin`).
- Non-block detail pages (a service, a post) have nothing to annotate; their
  editing stays in the admin.
