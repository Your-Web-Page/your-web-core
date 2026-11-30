import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    cache: 'src/cache/cms-cache.ts',
    routing: 'src/routing/content-routes.ts',
    'payload/rest': 'src/payload/rest.ts',
    'payload/graphql': 'src/payload/graphql.ts',
    'payload/admin': 'src/payload/admin.tsx',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  splitting: false,
  sourcemap: true,
  external: [
    'next',
    'payload',
    'react',
    'react-dom',
    '@payloadcms/next',
    /^next\//,
    /^@payloadcms\//,
  ],
});
