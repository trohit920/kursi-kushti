/**
 * The last step of every build: fails it if any built chunk holds what the oldest browsers we promise
 * cannot run. Anything that stops it from reading the chunks fails the build too, by throwing.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { problemsIn } from './chunkSyntax.mjs';

const ASSET_DIR = 'dist/assets';
const FAILURE_EXIT_CODE = 1;

const chunks = readdirSync(ASSET_DIR).filter((name) => name.endsWith('.js'));
let failed = chunks.length === 0;
for (const name of chunks) {
  const problems = problemsIn(readFileSync(join(ASSET_DIR, name), 'utf8'));
  if (problems.length > 0) {
    failed = true;
    process.stderr.write(`${name}: ${problems.join(', ')}\n`);
  }
}
process.stdout.write(`checked ${chunks.length} built chunks: ${failed ? 'FAILED' : 'ok'}\n`);
if (failed) process.exitCode = FAILURE_EXIT_CODE;
