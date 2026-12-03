/**
 * Schema-derived social tokens.
 *
 * Core never hardcodes a section field. Every visible scalar, relationship,
 * rich-text, array, block and media field becomes a token, including fields
 * added later by a plugin. Handlebars expressions are generated from the path
 * so lists, nested arrays and image fields all work.
 */
import type { Payload } from 'payload';
import { lexicalToPlainText } from '../lexical/text.js';
import {
  contentRoutesWithDefaults,
  sectionPath,
} from '../../routing/content-routes.js';
import type { SiteGroup } from '../../payload/site-runtime.js';

/** The kinds of values a token can insert. */
export type SocialTokenKind =
  | 'text'
  | 'richText'
  | 'relationship'
  | 'list'
  | 'imageUrl'
  | 'imageAlt'
  | 'url'
  | 'date'
  | 'number'
  | 'boolean'
  | 'email';

/** One token shown in the field picker. */
export interface SocialToken {
  /** Schema path, e.g. `steps[].title` or `image`. Used for samples and checks. */
  path: string;
  label: string;
  kind: SocialTokenKind;
  /** Exactly what the picker inserts. */
  handlebars: string;
  /** A sample from the selected/preview document, when one is available. */
  sample?: string;
}

/** One image field discoverable on the collection. */
export interface SocialImageField {
  path: string;
  label: string;
  multiple: boolean;
}

/** The complete token surface for a group. */
export interface SocialTokenSchema {
  tokens: SocialToken[];
  imageFields: SocialImageField[];
}

type AnyField = {
  type?: string;
  name?: string;
  label?: unknown;
  fields?: AnyField[];
  tabs?: Array<{ name?: string; label?: unknown; fields?: AnyField[] }>;
  blocks?: Array<{ slug?: string; labels?: unknown; label?: unknown; fields?: AnyField[] }>;
  relationTo?: unknown;
  hasMany?: boolean;
  admin?: { hidden?: boolean; readOnly?: boolean; condition?: unknown };
  hidden?: boolean;
  virtual?: boolean;
};

/** Read a Payload label without evaluating arbitrary code in the browser. */
export function socialLabel(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.en === 'string' && record.en.trim()) return record.en.trim();
    const first = Object.values(record).find(
      (entry): entry is string => typeof entry === 'string' && Boolean(entry.trim()),
    );
    if (first) return first;
  }
  return fallback;
}

/** Turn a schema key into a readable label. */
function humanize(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

/** Fields that are implementation detail, never useful copy. */
function shouldSkip(field: AnyField): boolean {
  const name = String(field.name ?? '');
  if (!name) return true;
  if (field.virtual === true || field.hidden === true || field.admin?.hidden === true) {
    return true;
  }
  return ['id', 'createdAt', 'updatedAt', '_status', 'sizes', 'filename', 'mimeType', 'url'].includes(
    name,
  );
}

/** Is this a media upload field? */
function isImageField(field: AnyField): boolean {
  if (field.type !== 'upload') return false;
  const targets = Array.isArray(field.relationTo) ? field.relationTo : [field.relationTo];
  return targets.some((target) => target === 'media' || target === undefined);
}

/** Build a Handlebars expression for one path, including nested arrays. */
export function expressionForPath(path: string, leaf = ''): string {
  const withLeaf = leaf ? `${path}.${leaf}` : path;
  const parts = withLeaf.split('.').filter(Boolean);
  const arrays = parts.filter((part) => part.endsWith('[]'));
  if (!arrays.length) return `doc.${withLeaf}`;

  let current = 'doc';
  let body = '';
  for (const part of parts) {
    if (part.endsWith('[]')) {
      const name = part.slice(0, -2);
      const root = current === 'doc' ? `doc.${name}` : `${current}.${name}`;
      body += `{{#each ${root}}}`;
      current = 'this';
    } else {
      body += `{{${current}.${part}}}`;
    }
  }
  body += '\n';
  return `${body}${'{{/each}}'.repeat(arrays.length)}`;
}

/** The readable path with arrows for labels. */
function labelPath(prefix: string, label: string): string {
  return prefix ? `${prefix} → ${label}` : label;
}

/**
 * Walk the collection schema and collect its tokens.
 *
 * @param fields - Payload fields after all plugins have run.
 */
export function tokensFromFields(fields: unknown[]): SocialTokenSchema {
  const tokens: SocialToken[] = [];
  const imageFields: SocialImageField[] = [];
  const seen = new Set<string>();

  const addToken = (token: SocialToken): void => {
    if (seen.has(`${token.path}:${token.kind}`)) return;
    seen.add(`${token.path}:${token.kind}`);
    tokens.push(token);
  };

  const addImage = (path: string, label: string): void => {
    const multiple = path.includes('[]');
    if (!imageFields.some((entry) => entry.path === path)) {
      imageFields.push({ path, label, multiple });
    }
    addToken({
      path,
      label: `${label} URL`,
      kind: 'imageUrl',
      handlebars: `{{${expressionForPath(path, 'url')}}}`,
    });
    addToken({
      path,
      label: `${label} alt text`,
      kind: 'imageAlt',
      handlebars: `{{${expressionForPath(path, 'alt')}}}`,
    });
  };

  const walk = (list: AnyField[], prefix: string, labelPrefix: string, depth: number): void => {
    if (depth > 6) return;
    for (const field of list) {
      if (!field || typeof field !== 'object') continue;

      if (field.type === 'tabs') {
        for (const tab of field.tabs ?? []) {
          const tabLabel = socialLabel(tab.label, humanize(String(tab.name ?? 'Tab')));
          walk(
            tab.fields ?? [],
            tab.name ? `${prefix}${tab.name}.` : prefix,
            labelPrefix,
            depth + 1,
          );
          void tabLabel;
        }
        continue;
      }

      if (field.type === 'collapsible' || field.type === 'row') {
        walk(field.fields ?? [], prefix, labelPrefix, depth + 1);
        continue;
      }

      if (shouldSkip(field)) continue;
      const name = String(field.name);
      const path = `${prefix}${name}`;
      const label = labelPath(labelPrefix, socialLabel(field.label, humanize(name)));

      if (field.type === 'group') {
        walk(field.fields ?? [], `${path}.`, labelPrefix, depth + 1);
        continue;
      }

      if (field.type === 'array' || field.type === 'blocks') {
        const childFields =
          field.type === 'array'
            ? (field.fields ?? [])
            : (field.blocks ?? []).flatMap((block) => block.fields ?? []);
        const scalarChild = childFields.find(
          (child) =>
            !child.admin?.hidden &&
            ['text', 'textarea', 'email', 'select', 'date', 'number', 'checkbox'].includes(
              String(child.type),
            ) &&
            typeof child.name === 'string',
        );

        addToken({
          path,
          label: `${label} (list)`,
          kind: 'list',
          handlebars: scalarChild
            ? `{{#each doc.${path}}}{{this.${String(scalarChild.name)}}}\n{{/each}}`
            : `{{socialJoin doc.${path}}}`,
        });

        walk(childFields, `${path}[].`, label, depth + 1);
        continue;
      }

      if (isImageField(field)) {
        addImage(path, label);
        continue;
      }

      if (field.type === 'upload') continue;

      const kind: SocialTokenKind | null =
        field.type === 'richText'
          ? 'richText'
          : field.type === 'relationship'
            ? 'relationship'
            : field.type === 'date'
              ? 'date'
              : field.type === 'number'
                ? 'number'
                : field.type === 'checkbox'
                  ? 'boolean'
                  : field.type === 'email'
                    ? 'email'
                    : ['text', 'textarea', 'select', 'radio'].includes(String(field.type))
                      ? 'text'
                      : null;
      if (!kind) continue;

      addToken({
        path,
        label,
        kind,
        handlebars: `{{${expressionForPath(path)}}}`,
      });
    }
  };

  walk(fields as AnyField[], '', '', 0);

  addToken({
    path: 'url',
    label: 'Public URL',
    kind: 'url',
    handlebars: `{{${expressionForPath('url')}}}`,
  });

  return { tokens, imageFields };
}

/** Split a token path into its object keys, ignoring array markers. */
function pathSegments(path: string): string[] {
  return path
    .replace(/\[\]/g, '')
    .split('.')
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Every value a token path resolves to. Arrays are flattened. */
export function valuesAtPath(value: unknown, path: string): unknown[] {
  const segments = pathSegments(path);
  let current: unknown[] = [value];
  for (const segment of segments) {
    const next: unknown[] = [];
    for (const item of current) {
      if (Array.isArray(item)) {
        for (const child of item) {
          if (child && typeof child === 'object') {
            next.push((child as Record<string, unknown>)[segment]);
          }
        }
      } else if (item && typeof item === 'object') {
        next.push((item as Record<string, unknown>)[segment]);
      }
    }
    current = next;
  }
  return current.flatMap((entry) => (Array.isArray(entry) ? entry : [entry]));
}

/** A short, readable sample for a token value. */
export function sampleValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim().slice(0, 180);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    if ('root' in (value as Record<string, unknown>)) {
      return lexicalToPlainText(value).slice(0, 180);
    }
    const record = value as Record<string, unknown>;
    for (const key of ['title', 'name', 'label', 'question', 'heading', 'url', 'value']) {
      if (typeof record[key] === 'string' && record[key].trim()) {
        return String(record[key]).trim().slice(0, 180);
      }
    }
    return '';
  }
  return String(value).slice(0, 180);
}

/** Samples for a schema, using one real document when available. */
export function applySamples(
  schema: SocialTokenSchema,
  document: Record<string, unknown> | null | undefined,
): SocialTokenSchema {
  if (!document) return schema;
  return {
    ...schema,
    tokens: schema.tokens.map((token) => {
      const values = valuesAtPath(document, token.path);
      const sample = values.map(sampleValue).filter(Boolean).join(' · ').slice(0, 180);
      return sample ? { ...token, sample } : token;
    }),
  };
}

/** Absolute an upload or URL value against the site origin. */
export function absoluteSocialUrl(
  value: unknown,
  origin: string,
): string {
  const raw =
    typeof value === 'string'
      ? value
      : value && typeof value === 'object'
        ? String((value as Record<string, unknown>).url ?? '')
        : '';
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${origin.replace(/\/+$/, '')}/${raw.replace(/^\/+/, '')}`;
}

/** Public URL of one group document. */
export async function socialDocumentUrl(
  payload: Payload,
  group: SiteGroup,
  document: Record<string, unknown>,
  origin: string,
): Promise<string> {
  const settings = await payload
    .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
    .catch(() => null);
  const routes = contentRoutesWithDefaults(settings);
  try {
    const slug = typeof document.slug === 'string' ? document.slug.trim() : '';
    const path =
      group.detail && slug
        ? sectionPath(group.key as never, routes, slug)
        : sectionPath(group.key as never, routes);
    return `${origin.replace(/\/+$/, '')}${path}`;
  } catch {
    return origin.replace(/\/+$/, '');
  }
}

/** Normalise one value for Handlebars, keeping arrays for loops. */
function normaliseValue(
  value: unknown,
  field: AnyField | undefined,
  origin: string,
  depth: number,
): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((entry) => {
      if (field?.type === 'blocks' && entry && typeof entry === 'object') {
        const blockType = (entry as Record<string, unknown>).blockType;
        const block = field.blocks?.find((candidate) => candidate.slug === blockType);
        return block
          ? normaliseValue(entry, { type: 'group', fields: block.fields }, origin, depth + 1)
          : entry;
      }
      // An array of uploads stores the upload objects directly. An array of
      // groups stores an object with named children (including a possible
      // upload child), so those entries must be walked with the array fields.
      const onlyChild = field?.type === 'array' && field.fields?.length === 1
        ? field.fields[0]
        : undefined;
      const entryLooksLikeUpload =
        entry &&
        typeof entry === 'object' &&
        ('url' in (entry as Record<string, unknown>) ||
          'filename' in (entry as Record<string, unknown>) ||
          'mimeType' in (entry as Record<string, unknown>));
      if (onlyChild && (onlyChild.type === 'upload' || onlyChild.type === 'relationship') && entryLooksLikeUpload) {
        return normaliseValue(entry, onlyChild, origin, depth + 1);
      }
      return normaliseValue(entry, field, origin, depth + 1);
    });
  }
  if (typeof value !== 'object') return value;
  if ('root' in (value as Record<string, unknown>)) return lexicalToPlainText(value);

  if (field?.type === 'upload' || isImageField(field as AnyField)) {
    const upload = value as Record<string, unknown>;
    return {
      ...upload,
      url: absoluteSocialUrl(upload, origin),
      alt: typeof upload.alt === 'string' ? upload.alt : '',
      width: upload.width,
      height: upload.height,
      mimeType: upload.mimeType,
    };
  }

  if (field?.type === 'relationship') {
    const relation = value as Record<string, unknown>;
    const label =
      relation.title ?? relation.name ?? relation.label ?? relation.question ?? relation.value;
    return {
      id: relation.id,
      label: typeof label === 'string' ? label : '',
      title: typeof relation.title === 'string' ? relation.title : '',
      name: typeof relation.name === 'string' ? relation.name : '',
    };
  }

  const result: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  const children = field?.fields ?? [];
  for (const child of children) {
    if (!child.name || shouldSkip(child)) continue;
    result[child.name] = normaliseValue(result[child.name], child, origin, depth + 1);
  }
  return result;
}

/** Resolve a raw collection document into the shape templates read. */
export function resolveDocumentForTokens(args: {
  document: Record<string, unknown>;
  fields: unknown[];
  url: string;
  origin: string;
}): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};
  for (const field of args.fields as AnyField[]) {
    if (shouldSkip(field) && field.type !== 'tabs') continue;
    if (field.type === 'tabs') {
      for (const tab of field.tabs ?? []) {
        if (tab.name) {
          const tabData =
            args.document[tab.name] && typeof args.document[tab.name] === 'object'
              ? (args.document[tab.name] as Record<string, unknown>)
              : {};
          resolved[tab.name] = resolveDocumentForTokens({
            document: tabData,
            fields: tab.fields ?? [],
            url: args.url,
            origin: args.origin,
          });
        } else {
          Object.assign(
            resolved,
            resolveDocumentForTokens({
              document: args.document,
              fields: tab.fields ?? [],
              url: args.url,
              origin: args.origin,
            }),
          );
        }
      }
      continue;
    }
    if (field.type === 'group' && field.name) {
      resolved[field.name] = normaliseValue(
        args.document[field.name],
        field,
        args.origin,
        0,
      );
      continue;
    }
    if (!field.name) continue;
    resolved[field.name] = normaliseValue(
      args.document[field.name],
      field,
      args.origin,
      0,
    );
  }
  resolved.url = args.url;
  return resolved;
}

/** Find token references the schema does not know about. */
export function unknownDocTokens(template: string, schema: SocialTokenSchema): string[] {
  const unknown = new Set<string>();
  const paths = new Set(schema.tokens.map((token) => token.path));
  const imagePaths = new Set(schema.imageFields.map((field) => `${field.path}.url`));

  for (const match of template.matchAll(/\{\{\s*#?each\s+doc\.([A-Za-z0-9_.]+)/g)) {
    const path = match[1].replace(/\.+$/, '');
    if (!paths.has(path) && !paths.has(path.replace(/\[\]$/, ''))) unknown.add(path);
  }
  for (const match of template.matchAll(/\{\{\s*doc\.([A-Za-z0-9_.]+)/g)) {
    const path = match[1].replace(/\.+$/, '');
    if (paths.has(path) || imagePaths.has(path)) continue;
    const withoutLeaf = path.replace(/\.(url|alt)$/, '');
    if (paths.has(withoutLeaf) || imagePaths.has(path)) continue;
    unknown.add(path);
  }
  return [...unknown];
}

/** Document paths a template actually references, including conditionals and loops. */
export function docTokenPaths(template: string): string[] {
  const paths = new Set<string>();
  for (const match of template.matchAll(
    /\{\{\s*[#/]?(?:if|unless|each|with)?\s*doc\.([A-Za-z0-9_.]+)/g,
  )) {
    const path = match[1].replace(/\.+$/, '');
    if (path) paths.add(path);
  }
  return [...paths];
}

/** Empty scalar token values, used as a non-blocking warning. */
export function emptyDocTokens(
  document: Record<string, unknown>,
  schema: SocialTokenSchema,
  usedPaths?: string[],
): string[] {
  const used = usedPaths?.length ? new Set(usedPaths) : null;
  const empty = new Set<string>();
  for (const token of schema.tokens) {
    if (token.kind === 'imageAlt' || token.kind === 'url') continue;
    if (used && !used.has(token.path)) continue;
    const values = valuesAtPath(document, token.path);
    if (!values.some((value) => sampleValue(value).length > 0)) empty.add(token.path);
  }
  return [...empty];
}
