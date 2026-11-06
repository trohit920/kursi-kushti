/**
 * Turns procedural maps into shared textures. Each kind and size is painted once and kept, so a second
 * match does not paint again; a texture marked shared survives the disposal of whatever used it, and a
 * new renderer simply uploads it afresh.
 */

import * as THREE from 'three';
import { generateMaps, type MapKind } from './proceduralMaps';

/** The textures of one surface. */
export interface MapTextures {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

/** The mark that keeps a texture from being released with a material that uses it. */
export const SHARED_TEXTURE_KEY = 'sharedTexture';

const cache = new Map<string, MapTextures>();

/** Wraps bytes as a tiling, mipmapped texture. */
function tilingTexture(
  bytes: Uint8Array<ArrayBuffer>,
  size: number,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
): THREE.Texture {
  const texture = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = colorSpace;
  texture.anisotropy = anisotropy;
  texture.userData[SHARED_TEXTURE_KEY] = true;
  texture.needsUpdate = true;
  return texture;
}

/** The shared textures of a kind at a size, painted the first time they are asked for. */
export function mapTextures(kind: MapKind, size: number, anisotropy: number): MapTextures {
  const key = `${kind}:${size}:${anisotropy}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  const maps = generateMaps(kind, size);
  const made: MapTextures = {
    map: tilingTexture(maps.albedo, size, THREE.SRGBColorSpace, anisotropy),
    normalMap: tilingTexture(maps.normal, size, THREE.NoColorSpace, anisotropy),
    roughnessMap: tilingTexture(maps.surface, size, THREE.NoColorSpace, anisotropy),
  };
  cache.set(key, made);
  return made;
}
