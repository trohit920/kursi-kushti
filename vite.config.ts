import { defineConfig } from 'vitest/config';
import { serviceWorkerPlugin } from './scripts/serviceWorkerBuild';

/**
 * Three.js goes in its own chunk, cached apart from the game. It is about 560 kB minified and cannot be
 * split further, so the size warning starts above that; every other chunk stays well under it.
 */
const VENDOR_CHUNK_LIMIT_KB = 600;

/**
 * Three.js, apart from the glTF loader and its meshopt decoder: those load only when a fighter's 3D
 * model is first wanted, so they get a chunk of their own.
 */
const THREE_CORE = /node_modules[\\/]three[\\/](?!examples[\\/]jsm[\\/](?:loaders|libs)[\\/])/;

/**
 * The oldest browsers with WebGL 2 that the game promises to load in. Without this the default keeps
 * class static blocks in the Three.js chunk, which iOS below 16.4 cannot parse. Checked after every build
 * by scripts/checkChunks.mjs.
 */
const OLDEST_BROWSERS = ['es2020', 'safari15', 'chrome88', 'edge88', 'firefox84'];

export default defineConfig({
  plugins: [serviceWorkerPlugin()],
  build: {
    target: OLDEST_BROWSERS,
    chunkSizeWarningLimit: VENDOR_CHUNK_LIMIT_KB,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: THREE_CORE }],
        },
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
