/**
 * Payload plugin that wires the inline visual-editing bridge into every
 * live-preview-enabled collection and global.
 */
import type { CollectionConfig, Config, GlobalConfig, Plugin } from 'payload';
import { coreAdminComponents } from '../components/paths.js';

export interface VisualEditorPluginOptions {
  /** Disable the plugin without removing it from `corePlugins`. */
  enabled?: boolean;
  /** Optional explicit collection slugs to attach to. Defaults to all live-preview collections. */
  collections?: readonly string[];
  /** Optional explicit global slugs to attach to. Defaults to all live-preview globals. */
  globals?: readonly string[];
}

type AdminEditComponent = string | { path: string; exportName?: string };

function componentKey(component: AdminEditComponent): string {
  if (typeof component === 'string') return component;
  return component.exportName ? `${component.path}#${component.exportName}` : component.path;
}

function appendBeforeDocumentControls(
  existing: readonly AdminEditComponent[] | undefined,
  bridge: string,
): AdminEditComponent[] {
  const list = Array.isArray(existing) ? [...existing] : [];
  if (list.some((item) => componentKey(item) === bridge)) {
    return list;
  }
  return [...list, bridge];
}

function attachToCollection(
  collection: CollectionConfig,
  bridge: string,
): CollectionConfig {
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
          beforeDocumentControls: appendBeforeDocumentControls(
            edit.beforeDocumentControls as readonly AdminEditComponent[] | undefined,
            bridge,
          ) as NonNullable<NonNullable<CollectionConfig['admin']>['components']>['edit'] extends infer E
            ? E extends { beforeDocumentControls?: infer B }
              ? B
              : never
            : never,
        },
      },
    },
  };
}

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
          beforeDocumentControls: appendBeforeDocumentControls(
            edit.beforeDocumentControls as readonly AdminEditComponent[] | undefined,
            bridge,
          ) as NonNullable<NonNullable<GlobalConfig['admin']>['components']>['edit'] extends infer E
            ? E extends { beforeDocumentControls?: infer B }
              ? B
              : never
            : never,
        },
      },
    },
  };
}

/**
 * Attach the VisualEditorBridge component to Payload's document edit controls
 * so Live Preview documents get inline field editing and block reordering.
 */
export function createVisualEditorPlugin(
  options: VisualEditorPluginOptions = {},
): Plugin {
  const plugin: Plugin = (config: Config): Config => {
    if (options.enabled === false) return config;

    const bridge = coreAdminComponents.visualEditorBridge;
    const hasGlobalLivePreview = Boolean(config.admin?.livePreview);
    const collectionAllowlist = options.collections ? new Set(options.collections) : null;
    const globalAllowlist = options.globals ? new Set(options.globals) : null;

    return {
      ...config,
      collections: (config.collections ?? []).map((collection) => {
        const matches = collectionAllowlist
          ? collectionAllowlist.has(collection.slug)
          : hasGlobalLivePreview || Boolean(collection.admin?.livePreview);
        return matches ? attachToCollection(collection, bridge) : collection;
      }),
      globals: (config.globals ?? []).map((global) => {
        const matches = globalAllowlist
          ? globalAllowlist.has(global.slug)
          : hasGlobalLivePreview || Boolean(global.admin?.livePreview);
        return matches ? attachToGlobal(global, bridge) : global;
      }),
    };
  };

  return plugin;
}
