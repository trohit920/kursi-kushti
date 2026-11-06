/**
 * Toon-shading helpers shared by the fighters and the arena: a stepped gradient, solid toon parts
 * with an inverted-hull outline, and disposal of a built object tree.
 */

import * as THREE from 'three';

/** Brightness of each lighting band, from shadow to highlight, in 0..255. */
const GRADIENT_BANDS: readonly number[] = [110, 110, 185, 185, 255, 255];

/** Builds the stepped lighting ramp that gives MeshToonMaterial its hard bands. */
export function createToonGradient(): THREE.DataTexture {
  const texture = new THREE.DataTexture(
    Uint8Array.from(GRADIENT_BANDS),
    GRADIENT_BANDS.length,
    1,
    THREE.RedFormat,
  );
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Builds a geometry of a part, grown by `extra` scene units for its outline hull. */
export type GeometryBuilder = (extra: number) => THREE.BufferGeometry;

/** Builds a mesh with a slightly larger black back-face hull as its outline. */
export function outlinedMesh(
  build: GeometryBuilder,
  material: THREE.Material,
  outline: THREE.Material,
  thickness: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(build(0), material);
  mesh.add(new THREE.Mesh(build(thickness), outline));
  return mesh;
}

/** Releases a material and every texture it references. */
function disposeMaterial(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) value.dispose();
  }
  material.dispose();
}

/** Releases all geometries, materials and textures under an object. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.InstancedMesh) node.dispose();
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    const materials: THREE.Material[] = Array.isArray(node.material)
      ? node.material
      : [node.material];
    for (const material of materials) disposeMaterial(material);
  });
}
