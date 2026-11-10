// Renders review stills: one bundle, then a JPEG per requested frame.
// Usage: node scripts/stills.mjs <IntroEn|IntroHi> <frame> [frame ...]  -> out/stills/<id>-<frame>.jpg
import {mkdirSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition} from '@remotion/renderer';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function main() {
  const [id, ...frames] = process.argv.slice(2);
  if (!id || frames.length === 0) {
    console.error('Usage: node scripts/stills.mjs <composition> <frame> [frame ...]');
    process.exit(2);
  }
  const serveUrl = await bundle({entryPoint: resolve(ROOT, 'src', 'index.ts'), publicDir: resolve(ROOT, 'public')});
  const composition = await selectComposition({serveUrl, id, chromiumOptions: {gl: 'angle'}});
  const outDir = resolve(ROOT, 'out', 'stills');
  mkdirSync(outDir, {recursive: true});
  for (const frame of frames.map(Number)) {
    const output = resolve(outDir, `${id}-${frame}.jpg`);
    await renderStill({serveUrl, composition, frame, output, imageFormat: 'jpeg', chromiumOptions: {gl: 'angle'}});
    console.log(output);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
