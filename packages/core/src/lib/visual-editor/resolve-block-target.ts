/**
 * Turn a block picked in the preview into the schema a Payload drawer needs to
 * render that block's own fields against the open document form.
 */
import type { ClientField } from 'payload';
import type { VisualEditingSelection } from './protocol.js';

/** A field shape this module reads; Payload's client fields are wider. */
type FieldShape = {
  name?: string;
  type?: string;
  fields?: FieldShape[];
  tabs?: Array<{ name?: string; fields?: FieldShape[] }>;
  blocks?: BlockShape[];
  labels?: { singular?: unknown };
};

/** One block definition on a blocks field. */
type BlockShape = {
  slug?: string;
  labels?: { singular?: unknown };
  fields?: FieldShape[];
};

/** What the admin drawer renders. */
export interface ResolvedBlockTarget {
  /** Full dot-path of the blocks field, e.g. `layout` or `sections.layout`. */
  fieldPath: string;
  /** Last segment of that path, e.g. `layout`. */
  fieldName: string;
  /** The block slug, e.g. `hero`. */
  blockType: string;
  /** Form path of the block row, e.g. `layout.3`. */
  parentPath: string;
  /** Schema path of the block's fields, e.g. `pages.layout.hero`. */
  parentSchemaPath: string;
  /** Fields to render: the whole block, or the one field that was clicked. */
  fields: ClientField[];
  /** Drawer title. */
  label: string;
  /**
   * Layout-only container (collapsible/row/tabs) whose children are rendered.
   * Payload stores those children's values on the block row and nests their
   * field permissions under this container, so the editor needs both.
   */
  permissionsScope?: string;
}

/** Humanize a machine name the way the admin labels do. */
export function humanizeName(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/** Find a named field, looking through layout-only containers (tabs, rows). */
function findNamedField(fields: FieldShape[], name: string): FieldShape | null {
  for (const field of fields) {
    if (!field) continue;
    if (field.name === name) return field;
    if (field.type === 'tabs' && Array.isArray(field.tabs)) {
      for (const tab of field.tabs) {
        if (tab.name === name) return tab as FieldShape;
        if (!tab.name && Array.isArray(tab.fields)) {
          const nested = findNamedField(tab.fields, name);
          if (nested) return nested;
        }
      }
    }
    if ((field.type === 'collapsible' || field.type === 'row') && Array.isArray(field.fields)) {
      const nested = findNamedField(field.fields, name);
      if (nested) return nested;
    }
  }
  return null;
}

/** Find a field inside layout-only containers, with its top-level container. */
function findLayoutField(
  fields: FieldShape[],
  name: string,
): { field: FieldShape; container: FieldShape } | null {
  for (const field of fields) {
    if (!field) continue;
    if (field.name === name) return { field, container: field };
    if ((field.type === 'collapsible' || field.type === 'row') && Array.isArray(field.fields)) {
      const nested = findLayoutField(field.fields, name);
      if (nested) return { field: nested.field, container: field };
    }
    if (field.type === 'tabs' && Array.isArray(field.tabs)) {
      for (const tab of field.tabs) {
        if (!tab.name && Array.isArray(tab.fields)) {
          const nested = findLayoutField(tab.fields, name);
          if (nested) return { field: nested.field, container: field };
        }
      }
    }
  }
  return null;
}

/** Find the blocks field a dot path points at, descending through groups. */
function findBlocksField(fields: FieldShape[], path: string): FieldShape | null {
  const segments = path.split('.').filter(Boolean);
  let current = fields;

  for (let index = 0; index < segments.length; index += 1) {
    const field = findNamedField(current, segments[index]);
    if (!field) return null;
    if (index === segments.length - 1) {
      return field.type === 'blocks' && Array.isArray(field.blocks) ? field : null;
    }
    if (field.type === 'group' && Array.isArray(field.fields)) {
      current = field.fields;
      continue;
    }
    return null;
  }
  return null;
}

/** The block label Payload would show, falling back to a humanized slug. */
function blockLabel(block: BlockShape): string {
  const singular = block.labels?.singular;
  if (typeof singular === 'string' && singular.trim()) return singular.trim();
  return humanizeName(String(block.slug ?? 'block'));
}

/**
 * Resolve a selection to the block row and schema path.
 *
 * `schemaRoot` is the collection or global slug the document form is editing:
 * Payload's own block rows use `${schemaRoot}.${field}.${blockType}` as their
 * schema path and `${field}.${index}` as their form path, so the drawer binds
 * to exactly the rows the document form holds.
 */
export function resolveBlockTarget(
  fields: ClientField[],
  selection: VisualEditingSelection,
  schemaRoot: string,
): ResolvedBlockTarget | null {
  if (!selection || !schemaRoot) return null;
  const { field, index, blockType, fieldName } = selection;
  if (!field || !blockType) return null;
  if (!Number.isInteger(index) || index < 0) return null;

  // Collection detail pages edit a document's own fields (title, excerpt,
  // body, image) rather than a block row. The same drawer can render those
  // root fields against the open form with an empty parent path.
  if (field === 'document') {
    const rootFields = fields as FieldShape[];
    const picked = fieldName ? findNamedField(rootFields, fieldName) : null;
    if (fieldName && !picked) return null;
    // Payload adds its own bookkeeping fields to the client config. A whole
    // document editor should show the editor's content, not ids, timestamps or
    // the status field that the Save action already controls.
    const systemFields = new Set([
      'id',
      'createdAt',
      'updatedAt',
      'createdBy',
      'updatedBy',
      '_status',
    ]);
    const contentFields = rootFields.filter(
      (candidate) => !candidate.name || !systemFields.has(candidate.name),
    );
    const targetFields = (picked ? [picked] : contentFields) as ClientField[];
    if (!targetFields.length) return null;
    return {
      fieldPath: '',
      fieldName: 'document',
      blockType,
      parentPath: '',
      parentSchemaPath: schemaRoot,
      fields: targetFields,
      label: fieldName
        ? `${humanizeName(fieldName)} in ${humanizeName(blockType)}`
        : humanizeName(blockType),
    };
  }

  const blocksField = findBlocksField(fields as FieldShape[], field);
  if (!blocksField) return null;

  const block = blocksField.blocks?.find((candidate) => candidate.slug === blockType);
  if (!block) return null;

  const blockFields = (block.fields ?? []) as ClientField[];
  const picked = fieldName
    ? findLayoutField(block.fields as FieldShape[] | undefined ?? [], fieldName)
    : null;
  if (fieldName && !picked) return null;
  // A field in a collapsible/row is stored directly on the block row (those
  // containers do not add a path segment), so it can be rendered by itself
  // against the block row and its normal field permissions.
  const narrowed = picked ? [picked.field as ClientField] : blockFields;
  if (!narrowed.length) return null;

  const fieldNameOnly = field.split('.').filter(Boolean).pop() ?? field;
  const schemaPrefix = field.includes('.')
    ? `${schemaRoot}.${field.split('.').filter(Boolean).slice(0, -1).join('.')}`
    : schemaRoot;

  return {
    fieldPath: field,
    fieldName: fieldNameOnly,
    blockType,
    parentPath: `${field}.${index}`,
    parentSchemaPath: `${schemaPrefix}.${fieldNameOnly}.${blockType}`,
    fields: narrowed,
    ...(picked && picked.container !== picked.field && picked.container.name
      ? { permissionsScope: picked.container.name }
      : {}),
    label: fieldName
      ? `${humanizeName(fieldName)} in ${blockLabel(block)}`
      : blockLabel(block),
  };
}

/**
 * Field permissions for the fields the editor renders.
 *
 * A container's children are nested under its own `fields` map; when Payload
 * sanitizes everything to `true`, or a field really is top-level, the block
 * map is already the right shape.
 */
export function fieldPermissionsForScope(
  permissions: BlockFieldPermissions,
  scope?: string,
): BlockFieldPermissions {
  if (!scope || permissions === true) return permissions;
  const entry = permissions[scope];
  if (entry === true) return true;
  if (entry && typeof entry === 'object' && 'fields' in entry) {
    const nested = (entry as { fields?: unknown }).fields;
    if (nested === true) return true;
    if (nested && typeof nested === 'object') return nested as Record<string, unknown>;
  }
  return permissions;
}

/**
 * Read one field's permissions along a dot path through the document's field
 * permissions.
 *
 * Payload sanitizes a fully allowed fields map to the boolean `true`, and nests
 * each group's children under that field's own `fields` map, so a nested blocks
 * field cannot be read with a single property lookup. Mirrors the shape
 * `blockFieldPermissions` expects for the blocks field it names.
 */
export function fieldPermissionsAtPath(fieldsPermissions: unknown, path: string): unknown {
  const segments = path.split('.').filter(Boolean);
  if (!segments.length) return undefined;

  let current: unknown = fieldsPermissions;
  for (let index = 0; index < segments.length; index += 1) {
    if (current === true) return true;
    if (!current || typeof current !== 'object') return undefined;

    const segment = segments[index];
    // Only own properties count; inherited names like `constructor` are not
    // fields, and a preview can send any string it likes.
    if (!Object.prototype.hasOwnProperty.call(current, segment)) return undefined;

    const entry = (current as Record<string, unknown>)[segment];
    if (index === segments.length - 1) return entry;
    // A parent that is entirely allowed sanitizes to `true`, which grants its
    // children too, so a deeper segment must not look for a missing map.
    if (entry === true) return true;
    current = entry && typeof entry === 'object' ? (entry as { fields?: unknown }).fields : undefined;
  }
  return undefined;
}

/** Field-level permissions for one block, or `true` when all are allowed. */
export type BlockFieldPermissions = Record<string, unknown> | true;

/**
 * Read one block's field permissions out of its blocks field permissions.
 *
 * `RenderFields` expects the permissions of the fields it renders, keyed by
 * field name. A blocks field stores them one level deeper, under
 * `blocks[blockType].fields`, which is the level Payload's own block rows hand
 * to `RenderFields`. Passing the blocks field's object instead makes every
 * field look unreadable and renders an empty drawer.
 */
export function blockFieldPermissions(
  fieldPermissions: unknown,
  blockType: string,
): BlockFieldPermissions | undefined {
  if (fieldPermissions === true) return true;
  if (!fieldPermissions || typeof fieldPermissions !== 'object') return undefined;

  const permissions = fieldPermissions as {
    blocks?: unknown;
    create?: unknown;
    read?: unknown;
    update?: unknown;
  };
  if (permissions.blocks === true) return true;

  // Payload's BlockRow reads the block's own entry, then the shared block map.
  const blocks =
    permissions.blocks && typeof permissions.blocks === 'object'
      ? (permissions.blocks as Record<string, unknown>)
      : undefined;
  const block = blocks ? (blocks[blockType] ?? blocks) : undefined;
  if (block === true) return true;

  const fields =
    block && typeof block === 'object' ? (block as { fields?: unknown }).fields : undefined;
  if (fields === true) return true;
  if (fields && typeof fields === 'object') return fields as Record<string, unknown>;

  // A blocks field that grants read but no write stays visible and read-only in
  // Payload's own rows; RenderFields needs a field map to render those inputs.
  // Without one the drawer would wait forever instead of showing read-only fields.
  if (!block && permissions.read === true) {
    const missingWrite = !permissions.create || !permissions.update;
    const keys = Object.keys(permissions);
    if (missingWrite || (keys.length === 1 && permissions.read === true)) {
      return { read: true };
    }
  }

  return undefined;
}

/** What the admin drawer can show for a picked block. */
export type DrawerPermissions =
  | { status: 'loading' }
  | { status: 'denied' }
  | { status: 'ready'; permissions: BlockFieldPermissions };

/**
 * Compose the document's field permissions into the drawer state.
 *
 * `docPermissions` is absent while Payload still resolves access. Once it is
 * present, a block that yields no field map is not readable through
 * `RenderFields`; treating that as "still loading" would leave the drawer
 * spinning forever instead of saying so.
 */
export function resolveDrawerPermissions(
  docPermissions: { fields?: unknown } | null | undefined,
  fieldPath: string,
  blockType: string,
): DrawerPermissions {
  if (!docPermissions) return { status: 'loading' };
  if (!fieldPath) {
    const root = docPermissions.fields;
    if (root === true) return { status: 'ready', permissions: true };
    if (root && typeof root === 'object' && Object.keys(root).length) {
      return { status: 'ready', permissions: root as BlockFieldPermissions };
    }
    return { status: 'denied' };
  }
  const permissions = blockFieldPermissions(
    fieldPermissionsAtPath(docPermissions.fields, fieldPath),
    blockType,
  );
  return permissions ? { status: 'ready', permissions } : { status: 'denied' };
}
