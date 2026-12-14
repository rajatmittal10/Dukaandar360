import { defineConfig } from 'tsup';

// Bundles the API (and the shared package) into dist/ for production.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  clean: true,
  sourcemap: true,
  noExternal: ['@ims/shared'],
});
