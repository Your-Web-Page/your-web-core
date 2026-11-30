/** Module for media storage (payload/plugins/mediaStorage.ts). */
import { s3Storage } from '@payloadcms/storage-s3';
import type { Config, Plugin } from 'payload';
import { requireEnv } from '../../lib/http/env.js';
import { withMediaFallback } from '../../lib/media/serve-fallback.js';

/** Add the missing-variant fallback around the storage adapter's file handler. */
function withMediaFallbackHandler(config: Config): Config {
  return {
    ...config,
    collections: (config.collections ?? []).map((collection) => {
      if (collection.slug !== 'media' || !collection.upload || typeof collection.upload !== 'object') {
        return collection;
      }

      const handlers = collection.upload.handlers;
      if (!handlers?.length) return collection;

      return {
        ...collection,
        upload: {
          ...collection.upload,
          handlers: handlers.map((handler, index) =>
            index === handlers.length - 1 ? withMediaFallback(handler) : handler,
          ),
        },
      };
    }),
  };
}

/** createMediaStoragePlugin. */
export function createMediaStoragePlugin(): Plugin {
  const storageAdapter = s3Storage({
    bucket: requireEnv('S3_BUCKET'),
    collections: {
      media: { prefix: 'media' },
      'form-uploads': { prefix: 'form-uploads' },
    },
    config: {
      credentials: {
        accessKeyId: requireEnv('S3_ACCESS_KEY_ID'),
        secretAccessKey: requireEnv('S3_SECRET_ACCESS_KEY'),
      },
      endpoint: requireEnv('S3_ENDPOINT'),
      forcePathStyle: true,
      region: requireEnv('S3_REGION'),
    },
  }) as unknown as { init: (config: Config) => Config };

  return (config) => withMediaFallbackHandler(storageAdapter.init(config));
}
