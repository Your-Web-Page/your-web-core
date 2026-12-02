---
'@your-web-page/yourweb-core': minor
---

Add inline block editing to live preview. A site renders `<VisualEditing />` in its draft preview and wraps each page block in `<EditableBlock field="layout" index={index} blockType={block.blockType} enabled={draft}>`; clicking a block then opens that block's own fields in a Payload drawer bound to the document form, and the normal save refreshes the preview. The new `createVisualEditorPlugin` attaches the admin bridge to live-preview collections and globals, and only accepts messages from the preview window it opened, on an allowed origin.
