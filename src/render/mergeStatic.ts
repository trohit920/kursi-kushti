/**
 * Bakes the meshes of a group that never move into one mesh per material, which is what keeps the
 * arena's hundreds of bulbs, pennants and posts down to a handful of draw calls. Lights and anything
 * else that is not a plain mesh stay as they are.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UV_PER_UNIT_KEY } from './materials';

/** The attributes every merged mesh keeps; all built-in geometries have these three. */
const KEPT_ATTRIBUTES: readonly string[] = ['position', 'normal', 'uv'];

/** Raised when a group's meshes cannot be merged, which means a geometry has unusual attributes. */
export class StaticMergeError extends Error {
  constructor() {
    super('Could not merge the static meshes of a group');
    this.name = 'StaticMergeError';
  }
}

/**
 * Replaces a baked geometry's texture coordinates with ones laid from above, the front or the side,
 * by whichever way each vertex faces, so a detail map lies at one size on every piece.
 */
function layUvsByPosition(geometry: THREE.BufferGeometry, tilesPerUnit: number): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    const faceUp = ny >= nx && ny >= nz;
    const faceSide = !faceUp && nx >= nz;
    const u = faceSide ? position.getZ(i) : position.getX(i);
    const v = faceUp ? position.getZ(i) : position.getY(i);
    uv.setXY(i, u * tilesPerUnit, v * tilesPerUnit);
  }
}

/** Copies a mesh's geometry into the group's space, with only the attributes merging needs. */
function bakedCopy(mesh: THREE.Mesh, toGroup: THREE.Matrix4): THREE.BufferGeometry {
  const copy = new THREE.BufferGeometry();
  for (const name of KEPT_ATTRIBUTES) {
    copy.setAttribute(name, mesh.geometry.getAttribute(name).clone());
  }
  copy.setIndex(mesh.geometry.getIndex()?.clone() ?? null);
  mesh.updateWorldMatrix(true, false);
  return copy.applyMatrix4(toGroup.clone().multiply(mesh.matrixWorld));
}

/** Replaces every plain mesh under a group with one merged mesh per material. */
export function mergeStaticMeshes(group: THREE.Group): void {
  group.updateWorldMatrix(true, false);
  const toGroup = group.matrixWorld.clone().invert();
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const originals = new Set<THREE.BufferGeometry>();
  const baked: THREE.Mesh[] = [];
  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || node instanceof THREE.InstancedMesh) return;
    baked.push(node);
  });
  const receivers = new Set<THREE.Material>();
  for (const mesh of baked) {
    const material = mesh.material as THREE.Material;
    const copies = byMaterial.get(material) ?? [];
    const copy = bakedCopy(mesh, toGroup);
    const tilesPerUnit = material.userData[UV_PER_UNIT_KEY] as number | undefined;
    if (tilesPerUnit !== undefined) layUvsByPosition(copy, tilesPerUnit);
    copies.push(copy);
    byMaterial.set(material, copies);
    if (mesh.receiveShadow) receivers.add(material);
    originals.add(mesh.geometry);
  }
  for (const mesh of baked) mesh.removeFromParent();
  for (const geometry of originals) geometry.dispose();
  for (const [material, copies] of byMaterial) {
    const merged = mergeGeometries(copies);
    if (merged === null) throw new StaticMergeError();
    for (const copy of copies) copy.dispose();
    const mesh = new THREE.Mesh(merged, material);
    mesh.receiveShadow = receivers.has(material);
    group.add(mesh);
  }
}
