import { defineConfig } from 'vitest/config';

/**
 * Three.js goes in its own chunk, cached apart from the game. It is about 560 kB minified and cannot be
 * split further, so the size warning starts above that; every other chunk stays well under it.
 */
const VENDOR_CHUNK_LIMIT_KB = 600;

export default defineConfig({
  build: {
    chunkSizeWarningLimit: VENDOR_CHUNK_LIMIT_KB,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
