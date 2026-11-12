/*
 * Builds one fighter's game model from an image-to-3D mesh (SF3D output: one textured mesh standing in
 * an A-pose, facing -Z, on a thin ground disc). It normalises the mesh with normalise.ts (faces +Z,
 * ground disc cut away, upright, feet on y = 0, centred on x and z), then compresses it with the
 * glTF Transform CLI pinned in this folder: meshopt geometry, WebP texture at 1024 px, and a gentle
 * simplification that keeps the faces as they were. The result goes to public/models/<id>.glb.
 *
 * Usage, from this folder after `npm ci`:
 *   node build-avatar.mjs <source.glb> <fighterId>
 *
 * The fighter id must be a roster id (lower-case letters and digits). Source drawings and raw meshes
 * stay outside the repo; only the output model is committed.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { normaliseAvatar, optionsFor } from './normalise.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT_FOLDER = resolve(HERE, '../../public/models');
const CLI = join(HERE, 'node_modules/@gltf-transform/cli/bin/cli.js');
const FIGHTER_ID = /^[a-z][a-z0-9]*$/;
const BYTES_PER_KB = 1024;
const TRIANGLE_CORNERS = 3;
/** Measured on the pilot models: about 7.5k triangles and 200 KB, with the faces unchanged by eye. */
const OPTIMIZE_FLAGS = [
  '--compress',
  'meshopt',
  '--texture-compress',
  'webp',
  '--texture-size',
  '1024',
  '--simplify',
  'true',
  '--simplify-ratio',
  '0.35',
  '--simplify-error',
  '0.002',
];

/** Raised when the source is not the single textured mesh this script expects. */
class AvatarSourceError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AvatarSourceError';
  }
}

/** The one primitive of the source, checking its node has no transform of its own. */
function onlyPrimitive(document) {
  const root = document.getRoot();
  const meshNodes = root.listNodes().filter((node) => node.getMesh() !== null);
  const primitives = root.listMeshes().flatMap((mesh) => mesh.listPrimitives());
  if (meshNodes.length !== 1 || primitives.length !== 1) {
    throw new AvatarSourceError(`expected one mesh with one primitive, found ${primitives.length}`);
  }
  const identity = meshNodes[0]
    .getWorldMatrix()
    .every((value, i) => value === (i % 5 === 0 ? 1 : 0));
  if (!identity) throw new AvatarSourceError('the mesh node has a transform; bake it first');
  return primitives[0];
}

/** Reads the primitive's arrays as plain floats and 32-bit indices. */
function readArrays(primitive) {
  const array = (semantic) => {
    const accessor = primitive.getAttribute(semantic);
    return accessor === null ? null : Float32Array.from(accessor.getArray());
  };
  const indices = primitive.getIndices();
  if (indices === null) throw new AvatarSourceError('the mesh has no index list');
  return {
    positions: array('POSITION'),
    normals: array('NORMAL'),
    uvs: array('TEXCOORD_0'),
    indices: Uint32Array.from(indices.getArray()),
  };
}

/** Writes normalised arrays back into the primitive's accessors. */
function writeArrays(document, primitive, mesh) {
  const set = (semantic, values, type) => {
    if (values === null) return;
    const accessor = primitive.getAttribute(semantic);
    accessor.setArray(values).setType(type);
  };
  set('POSITION', mesh.positions, 'VEC3');
  set('NORMAL', mesh.normals, 'VEC3');
  set('TEXCOORD_0', mesh.uvs, 'VEC2');
  primitive.getIndices().setArray(mesh.indices);
  for (const semantic of primitive.listSemantics()) {
    if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(semantic)) {
      primitive.setAttribute(semantic, null);
    }
  }
  for (const node of document.getRoot().listNodes()) {
    node.setName(node.getMesh() ? 'fighter' : 'scene');
  }
}

/** Runs the glTF Transform CLI's optimize step. */
function optimize(input, output) {
  const run = spawnSync(process.execPath, [CLI, 'optimize', input, output, ...OPTIMIZE_FLAGS], {
    stdio: 'inherit',
  });
  if (run.status !== 0) throw new AvatarSourceError(`optimize failed with status ${run.status}`);
}

/** Counts the triangles of every primitive of a written model. */
async function triangleCount(io, path) {
  const document = await io.read(path);
  return document
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())
    .reduce(
      (sum, primitive) => sum + (primitive.getIndices()?.getCount() ?? 0) / TRIANGLE_CORNERS,
      0,
    );
}

/** Normalises and compresses one source model into public/models/<id>.glb. */
async function buildAvatar(sourcePath, fighterId) {
  if (!FIGHTER_ID.test(fighterId)) throw new AvatarSourceError(`bad fighter id "${fighterId}"`);
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const document = await io.read(sourcePath);
  const primitive = onlyPrimitive(document);
  const { mesh, report } = normaliseAvatar(readArrays(primitive), optionsFor(fighterId));
  writeArrays(document, primitive, mesh);
  const scratch = mkdtempSync(join(tmpdir(), 'avatar-'));
  try {
    const normalised = join(scratch, 'normalised.glb');
    await io.write(normalised, document);
    const output = join(OUTPUT_FOLDER, `${fighterId}.glb`);
    optimize(normalised, output);
    const kb = statSync(output).size / BYTES_PER_KB;
    const triangles = await triangleCount(io, output);
    const size = report.size.map((value) => value.toFixed(3)).join(' x ');
    console.info(
      `${fighterId}: ${kb.toFixed(0)} KB, ${triangles} triangles, size ${size} (w x h x d), ` +
        `ground triangles cut ${report.groundTrianglesRemoved}, ` +
        `lean fixed ${report.leanX.toFixed(3)} rad about X, ${report.leanZ.toFixed(3)} about Z`,
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const [sourcePath, fighterId] = process.argv.slice(2);
if (sourcePath === undefined || fighterId === undefined) {
  console.error('Usage: node build-avatar.mjs <source.glb> <fighterId>');
  process.exit(1);
}
await buildAvatar(resolve(sourcePath), fighterId);
