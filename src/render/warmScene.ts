/**
 * Getting a scene ready to draw with no stall: programs are asked for in small steps, with shadows on and
 * off so a tier can change live, then everything is drawn, hidden things too, through a one-pixel window,
 * so buffers and textures are on the card and shadow programs exist. Nothing compiles when a first hit
 * lands. In idle time the draw goes in parts, with a wait between, as a whole one is a long task.
 */

import * as THREE from 'three';
import type { LightRig } from './lighting';
import type { RendererHost } from './rendererHost';
import { noteStartProgress } from './startProgress';

/** Longest one run of compiling before giving way, in ms. */
const COMPILE_SLICE_MS = 6;
const SCISSOR_SIZE = 1;
/** Meshes drawn per part in idle time; few enough for a part to stay short. */
const MESHES_PER_PART = 6;

/** Lets anything waiting on the main thread go first. */
export function giveWay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** How preparation shares the main thread. */
export interface WarmPacing {
  /** Waits until the next piece of work may run; may throw to give up. */
  pace(): Promise<void>;
  /** True to draw a little at a time. */
  drawInParts: boolean;
}

/** The pace behind a loading screen, when someone is waiting for the result. */
export const PROMPT_PACING: WarmPacing = {
  pace: () => {
    noteStartProgress();
    return giveWay();
  },
  drawInParts: false,
};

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
async function compileInSlices(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  pace: () => Promise<void>,
): Promise<void> {
  let sliceStart = performance.now();
  for (const holder of programHolders(scene)) {
    renderer.compile(holder, camera, scene);
    if (performance.now() - sliceStart < COMPILE_SLICE_MS) continue;
    await pace();
    sliceStart = performance.now();
  }
}

/** Draws what is visible through one pixel. */
function drawThroughOnePixel(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): void {
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, SCISSOR_SIZE, SCISSOR_SIZE);
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  renderer.setScissorTest(false);
}

/** Every mesh of a scene, and every other node's visibility made true, with the way to put it back. */
function exposeScene(scene: THREE.Scene): { meshes: THREE.Object3D[]; restore(): void } {
  const changed: Array<[THREE.Object3D, boolean, boolean]> = [];
  const meshes: THREE.Object3D[] = [];
  scene.traverse((node) => {
    changed.push([node, node.visible, node.frustumCulled]);
    node.visible = true;
    node.frustumCulled = false;
    if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) meshes.push(node);
  });
  return {
    meshes,
    restore: () => {
      for (const [node, visible, culled] of changed) {
        node.visible = visible;
        node.frustumCulled = culled;
      }
    },
  };
}

/** Draws everything, hidden or not, once or in parts; everything is put back afterward. */
async function drawEverything(
  host: RendererHost,
  scene: THREE.Scene,
  camera: THREE.Camera,
  pacing: WarmPacing,
): Promise<void> {
  const { renderer } = host;
  const { meshes, restore } = exposeScene(scene);
  try {
    if (!pacing.drawInParts) {
      drawThroughOnePixel(renderer, scene, camera);
      host.noteCanvasDisturbed();
      return;
    }
    for (let start = 0; start < meshes.length; start += MESHES_PER_PART) {
      await pacing.pace();
      meshes.forEach((mesh, index) => {
        mesh.visible = index >= start && index < start + MESHES_PER_PART;
      });
      drawThroughOnePixel(renderer, scene, camera);
      host.noteCanvasDisturbed();
    }
  } finally {
    restore();
  }
}

/** Gets a whole scene ready to draw, whichever tier comes next; throws if a shader will not link. */
export async function warmScene(
  host: RendererHost,
  scene: THREE.Scene,
  camera: THREE.Camera,
  lights: LightRig,
  pacing: WarmPacing,
): Promise<void> {
  const { renderer } = host;
  const casting = lights.isCasting();
  try {
    lights.setShadowCasting(true);
    await compileInSlices(renderer, scene, camera, pacing.pace);
    lights.setShadowCasting(false);
    await compileInSlices(renderer, scene, camera, pacing.pace);
    await host.whenProgramsReady();
    host.verifyPrograms();
    lights.setShadowCasting(true);
    await drawEverything(host, scene, camera, pacing);
  } finally {
    lights.setShadowCasting(casting);
  }
  await host.whenProgramsReady();
  host.verifyPrograms();
  host.pinPrograms();
}
