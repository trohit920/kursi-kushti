/**
 * A tiny static file server for the game build, local to the capture run. It serves one folder on
 * 127.0.0.1 and refuses paths that climb out of it. The capture process owns it and closes it on exit.
 */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};
const NOT_FOUND = 404;
const OK = 200;

/** Resolves a request path inside root, or null when it would leave root or names no file. */
function fileFor(root, urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^([/\\])+/, '');
  const full = resolve(join(root, clean === '' ? 'index.html' : clean));
  if (!full.startsWith(resolve(root))) return null;
  try {
    const info = statSync(full);
    return info.isDirectory() ? join(full, 'index.html') : full;
  } catch {
    return null;
  }
}

/** Serves root on the port; resolves with a close function once listening. */
export function serveFolder(root, port) {
  const server = createServer((request, response) => {
    const file = fileFor(root, request.url ?? '/');
    if (file === null) {
      response.writeHead(NOT_FOUND).end();
      return;
    }
    response.writeHead(OK, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).on('error', () => response.end()).pipe(response);
  });
  return new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () =>
      resolveListen({ url: `http://127.0.0.1:${port}/`, close: () => server.close() }),
    );
  });
}
