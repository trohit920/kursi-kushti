/**
 * Getting a scene ready to draw with no stall: programs are asked for in small steps, then a draw of
 * everything, hidden things too, through a one-pixel window, so buffers and textures are on the card
 * and shadow programs exist before anyone is watching. Nothing is compiled when a first hit lands.
 */

import * as THREE from 'three';

/** Longest one run of compiling before giving way, in ms. */
const COMPILE_SLICE_MS = 6;
const SCISSOR_SIZE = 1;

/** Lets anything waiting on the main thread go first. */
export function giveWay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** One mesh per distinct material and kind of mesh, which is all the programs a scene needs. */
function programHolders(scene: THREE.Object3D): THREE.Mesh[] {
  const seen = new Set<string>();
  const holders: THREE.Mesh[] = [];
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.LineSegments)) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const kind = node instanceof THREE.InstancedMesh ? 'instanced' : 'plain';
    const key = `${kind}:${materials.map((material: THREE.Material) => material.uuid).join()}`;
    if (seen.has(key)) return;
    seen.add(key);
    holders.push(node as THREE.Mesh);
  });
  return holders;
}

/** Asks for every program of a scene with its lights as they are, in small steps. */
export async function compileInSlices(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): Promise<void> {
  let sliceStart = performance.now();
  for (const holder of programHolders(scene)) {
    renderer.compile(holder, camera, scene);
    if (performance.now() - sliceStart < COMPILE_SLICE_MS) continue;
    await giveWay();
    sliceStart = performance.now();
  }
}

/** Draws everything once, hidden or not, through one pixel; everything is put back afterward. */
export function drawEverythingOnce(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): void {
  const changed: Array<[THREE.Object3D, boolean, boolean]> = [];
  scene.traverse((node) => {
    changed.push([node, node.visible, node.frustumCulled]);
    node.visible = true;
    node.frustumCulled = false;
  });
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, SCISSOR_SIZE, SCISSOR_SIZE);
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  renderer.setScissorTest(false);
  for (const [node, visible, culled] of changed) {
    node.visible = visible;
    node.frustumCulled = culled;
  }
}
