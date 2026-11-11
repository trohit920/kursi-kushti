import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIGHTERS } from '../../src/core/data/fighters';
import { AVATARS } from '../../src/render/avatarCatalog';

/** Each model must stay small enough to load quickly on a phone. */
const MAX_MODEL_BYTES = 400 * 1024;
const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK_START = 20;
const JSON_LENGTH_OFFSET = 12;
/** Fragments a model's metadata must never carry: real names, or the art's source file names. */
const FORBIDDEN = ['modi', 'kejriwal', '.png', '.jpg', 'neta-art'];

const ENTRIES = Object.entries(AVATARS);
const MODEL_DIR = join('public', 'models');

/** The JSON chunk of a binary glTF file. */
function jsonChunk(bytes: Buffer): string {
  const length = bytes.readUInt32LE(JSON_LENGTH_OFFSET);
  return bytes.subarray(JSON_CHUNK_START, JSON_CHUNK_START + length).toString('utf8');
}

describe('fighter model files', () => {
  it.each(ENTRIES)('has a small binary glTF for %s', (_id, entry) => {
    const path = join('public', entry.path);
    expect(statSync(path).size).toBeLessThanOrEqual(MAX_MODEL_BYTES);
    expect(readFileSync(path).readUInt32LE(0)).toBe(GLB_MAGIC);
  });

  it.each(ENTRIES)('keeps names out of the metadata of %s', (_id, entry) => {
    const json = jsonChunk(readFileSync(join('public', entry.path))).toLowerCase();
    for (const fragment of FORBIDDEN) expect(json).not.toContain(fragment);
    expect(json).toContain('ext_meshopt_compression');
  });

  it.each(ENTRIES)('gives %s a model only if it is a roster fighter', (id) => {
    expect(Object.hasOwn(FIGHTERS, id)).toBe(true);
  });

  it('lists every shipped model in the catalog, so none ships unseen', () => {
    const shipped = readdirSync(MODEL_DIR).map((file) => `models/${file}`);
    expect(shipped.sort()).toEqual(ENTRIES.map(([, entry]) => entry.path).sort());
  });
});
