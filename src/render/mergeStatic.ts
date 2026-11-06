/**
 * Bakes the meshes of a group that never move into one mesh per material, which is what keeps the
 * arena's hundreds of bulbs, pennants and posts down to a handful of draw calls. Lights and anything
 * else that is not a plain mesh stay as they are.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** The attributes every merged mesh keeps; all built-in geometries have these three. */
const KEPT_ATTRIBUTES: readonly string[] = ['position', 'normal', 'uv'];

/** Raised when a group's meshes cannot be merged, which means a geometry has unusual attributes. */
export class StaticMergeError extends Error {
  constructor() {
    super('Could not merge the static meshes of a group');
    this.name = 'StaticMergeError';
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
  for (const mesh of baked) {
    const material = mesh.material as THREE.Material;
    const copies = byMaterial.get(material) ?? [];
    copies.push(bakedCopy(mesh, toGroup));
    byMaterial.set(material, copies);
    originals.add(mesh.geometry);
  }
  for (const mesh of baked) mesh.removeFromParent();
  for (const geometry of originals) geometry.dispose();
  for (const [material, copies] of byMaterial) {
    const merged = mergeGeometries(copies);
    if (merged === null) throw new StaticMergeError();
    for (const copy of copies) copy.dispose();
    group.add(new THREE.Mesh(merged, material));
  }
}
