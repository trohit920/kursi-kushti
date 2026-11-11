/**
 * Fetches fighters' 3D models on demand, once each, and keeps them for the session. Models load only for
 * fighters about to be seen in a match; a model that fails or is late gives way to the built figure,
 * with a warning naming the fighter, so a match never waits on the network for long or hangs.
 */

import * as THREE from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { avatarOf } from './avatarCatalog';
import { SHARED_TEXTURE_KEY } from './surfaceTextures';

/** A loaded model: plain float geometry in the model's own units, and its textured material. */
export interface AvatarAsset {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

/** Longest a match start waits for a model before using the built figure, in ms. */
export const AVATAR_WAIT_MS = 10_000;

/** Raised when a model file holds no textured mesh. */
export class AvatarFileError extends Error {
  constructor(fighterId: string) {
    super(`The model of ${fighterId} has no textured mesh.`);
    this.name = 'AvatarFileError';
  }
}

const loads = new Map<string, Promise<AvatarAsset | null>>();
const loaded = new Map<string, AvatarAsset>();
let loader: Promise<GLTFLoader> | null = null;

/**
 * The one glTF loader, with the meshopt decoder the models are compressed for. Both are fetched only
 * when a model is first wanted, so players who never meet a modelled fighter never download them.
 */
function gltfLoader(): Promise<GLTFLoader> {
  loader ??= Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]).then(([gltf, meshopt]) => new gltf.GLTFLoader().setMeshoptDecoder(meshopt.MeshoptDecoder));
  loader.catch(() => {
    loader = null;
  });
  return loader;
}

/** Copies an attribute into plain floats, undoing any quantisation. */
function floatAttribute(
  attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
): THREE.BufferAttribute {
  const values = new Float32Array(attribute.count * attribute.itemSize);
  for (let i = 0; i < attribute.count; i += 1) {
    for (let k = 0; k < attribute.itemSize; k += 1) {
      values[i * attribute.itemSize + k] = attribute.getComponent(i, k);
    }
  }
  return new THREE.BufferAttribute(values, attribute.itemSize);
}

/** Takes the model's one mesh out as float geometry with its node transforms baked in. */
function assetFrom(scene: THREE.Object3D, fighterId: string): AvatarAsset {
  let found: THREE.Mesh | null = null;
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (found === null && node instanceof THREE.Mesh) found = node;
  });
  const mesh = found as THREE.Mesh | null;
  if (mesh === null || !(mesh.material instanceof THREE.MeshStandardMaterial)) {
    throw new AvatarFileError(fighterId);
  }
  const source = mesh.geometry;
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const attribute = source.getAttribute(name);
    if (attribute !== undefined) geometry.setAttribute(name, floatAttribute(attribute));
  }
  if (source.index !== null) geometry.setIndex(Array.from(source.index.array));
  geometry.applyMatrix4(mesh.matrixWorld);
  if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
  source.dispose();
  const material = mesh.material;
  if (material.map !== null) material.map.userData[SHARED_TEXTURE_KEY] = true;
  return { geometry, material };
}

/** Raised when the server does not send a model file. */
export class AvatarFetchError extends Error {
  constructor(status: number) {
    super(`the server answered ${status}`);
    this.name = 'AvatarFetchError';
  }
}

/** Fetches a model file's bytes, at the same time as the loader code, so neither waits on the other. */
async function fetchModel(path: string): Promise<ArrayBuffer> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!response.ok) throw new AvatarFetchError(response.status);
  return response.arrayBuffer();
}

/** Loads a fighter's model; resolves to null, with a warning, if it cannot. */
async function load(fighterId: string, path: string): Promise<AvatarAsset | null> {
  try {
    const [parser, bytes] = await Promise.all([gltfLoader(), fetchModel(path)]);
    const gltf = await parser.parseAsync(bytes, '');
    const asset = assetFrom(gltf.scene, fighterId);
    loaded.set(fighterId, asset);
    return asset;
  } catch (error) {
    loads.delete(fighterId);
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(
      `The 3D model of ${fighterId} did not load (${reason}); the built figure stands in.`,
    );
    return null;
  }
}

/** Starts loading the models of these fighters, once each; fighters without one are skipped. */
export function requestAvatars(fighterIds: readonly string[]): void {
  for (const fighterId of fighterIds) {
    const entry = avatarOf(fighterId);
    if (entry === null || loads.has(fighterId)) continue;
    loads.set(fighterId, load(fighterId, entry.path));
  }
}

/** A fighter's model if it has arrived, or null. */
export function loadedAvatar(fighterId: string): AvatarAsset | null {
  return loaded.get(fighterId) ?? null;
}

/** The load under way for a fighter, or null if none was asked for. */
export function pendingAvatar(fighterId: string): Promise<AvatarAsset | null> | null {
  return loads.get(fighterId) ?? null;
}

/**
 * Waits up to a limit for a model already asked for; null when none was asked for, it failed or it is
 * late. It never asks again, so one failed load gives one warning per match.
 */
export async function avatarWithin(fighterId: string, waitMs: number): Promise<AvatarAsset | null> {
  const pending = pendingAvatar(fighterId);
  if (pending === null) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`The 3D model of ${fighterId} is late; the built figure stands in this match.`);
      resolve(null);
    }, waitMs);
  });
  try {
    return await Promise.race([pending, late]);
  } finally {
    clearTimeout(timer);
  }
}
