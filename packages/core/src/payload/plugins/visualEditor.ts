/**
 * Attach inline editing to every live-preview collection and global.
 *
 * The bridge only renders inside a live-preview document, so a collection
 * without live preview has nothing to attach to.
 */
import type { CollectionConfig, Config, GlobalConfig, Plugin } from 'payload';
import { coreAdminComponents } from '../components/paths.js';

/** Options for the inline editing plugin. */
export interface VisualEditorPluginOptions {
  /** Turn the plugin off without removing it from the default stack. */
  enabled?: boolean;
  /** Attach only to these collection slugs; defaults to live-preview collections. */
  collections?: readonly string[];
  /** Attach only to these global slugs; defaults to live-preview globals. */
  globals?: readonly string[];
}

type AdminComponent = string | { path: string; exportName?: string };

/** Compare components the way the import map resolves them. */
function componentKey(component: AdminComponent): string {
  if (typeof component === 'string') return component;
  return component.exportName ? `${component.path}#${component.exportName}` : component.path;
}

/** Append the bridge once, keeping any component the site already listed. */
function withBridge(existing: readonly AdminComponent[] | undefined, bridge: string): AdminComponent[] {
  const list = Array.isArray(existing) ? [...existing] : [];
  if (list.some((component) => componentKey(component) === bridge)) return list;
  return [...list, bridge];
}

/** Attach the bridge to one collection's edit controls. */
function attachToCollection(collection: CollectionConfig, bridge: string): CollectionConfig {
  const admin = collection.admin ?? {};
  const components = admin.components ?? {};
  const edit = components.edit ?? {};
  return {
    ...collection,
    admin: {
      ...admin,
      components: {
        ...components,
        edit: {
          ...edit,
          beforeDocumentControls: withBridge(
            edit.beforeDocumentControls as readonly AdminComponent[] | undefined,
            bridge,
          ),
        },
      },
    },
  } as CollectionConfig;
}

/** Attach the bridge to one global's edit controls. */
function attachToGlobal(global: GlobalConfig, bridge: string): GlobalConfig {
  const admin = global.admin ?? {};
  const components = admin.components ?? {};
  const edit = components.edit ?? {};
  return {
    ...global,
    admin: {
      ...admin,
      components: {
        ...components,
        edit: {
          ...edit,
          beforeDocumentControls: withBridge(
            edit.beforeDocumentControls as readonly AdminComponent[] | undefined,
            bridge,
          ),
        },
      },
    },
  } as GlobalConfig;
}

/** Wire inline editing into the admin's live-preview documents. */
export function createVisualEditorPlugin(options: VisualEditorPluginOptions = {}): Plugin {
  return (config: Config): Config => {
    if (options.enabled === false) return config;

    const bridge = coreAdminComponents.visualEditorBridge;
    const collectionAllowlist = options.collections ? new Set(options.collections) : null;
    const globalAllowlist = options.globals ? new Set(options.globals) : null;
    const adminLivePreview = Boolean(config.admin?.livePreview);

    return {
      ...config,
      collections: (config.collections ?? []).map((collection) => {
        const matches = collectionAllowlist
          ? collectionAllowlist.has(collection.slug)
          : adminLivePreview || Boolean(collection.admin?.livePreview);
        return matches ? attachToCollection(collection, bridge) : collection;
      }),
      globals: (config.globals ?? []).map((global) => {
        const matches = globalAllowlist
          ? globalAllowlist.has(global.slug)
          : adminLivePreview || Boolean(global.admin?.livePreview);
        return matches ? attachToGlobal(global, bridge) : global;
      }),
    };
  };
}
