/**
 * A fighter hidden by the set or a prop shows as a tinted silhouette: a second pass that draws only
 * where something in front covers that fighter, and never over another fighter, since nothing may
 * tint a fighter's clothes or hair (feet rings cover a fighter behind a fighter). It is a few instanced
 * ellipsoids on the joints, one draw call and very few triangles. Two stencil bits do the work: figures
 * set one where they draw, and the silhouette sets the other so each pixel is painted only once.
 */

import * as THREE from 'three';
import { overlayMaterial } from './materials';

/** One rough ellipsoid of a body, riding on a joint. */
export interface SilhouetteBone {
  joint: THREE.Object3D;
  /** Centre of the ellipsoid in the joint's own space. */
  center: readonly [number, number, number];
  radii: readonly [number, number, number];
}

/** Stencil bit a figure sets on every pixel it draws. */
export const FIGHTER_STENCIL_BIT = 1;
/** Stencil bit a silhouette sets, so overlapping ellipsoids leave one flat tint. */
export const SILHOUETTE_PAINTED_BIT = 2;
/** Figures draw after the set, so whatever hides one has already drawn, and their tag is the top one. */
const FIGURE_RENDER_ORDER = 1;

const OPACITY = 0.3;
const DETAIL_WIDTH = 10;
const DETAIL_HEIGHT = 7;
/** Draws after the feet rings. */
const RENDER_ORDER = 7;
/** Cut just above the floor, so the rounded bottom of a shin never shows through it. */
const FLOOR_CLIP_Y = 0.02;
const UP = new THREE.Vector3(0, 1, 0);

/** Tags what a material draws as part of a fighter. */
export function tagAsFighter(material: THREE.Material): void {
  material.stencilWrite = true;
  material.stencilRef = FIGHTER_STENCIL_BIT;
  material.stencilWriteMask = FIGHTER_STENCIL_BIT;
  material.stencilFunc = THREE.AlwaysStencilFunc;
  material.stencilZPass = THREE.ReplaceStencilOp;
}

/** Makes everything under a node draw with the figures, after the set. */
export function drawWithFigures(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) node.renderOrder = FIGURE_RENDER_ORDER;
  });
}

/** The silhouette of one fighter. */
export class XraySilhouette {
  readonly mesh: THREE.InstancedMesh;
  private readonly bones: readonly SilhouetteBone[];
  private readonly locals: THREE.Matrix4[];
  private readonly root: THREE.Object3D;
  private readonly scratch = new THREE.Matrix4();

  constructor(
    scene: THREE.Scene,
    root: THREE.Object3D,
    bones: readonly SilhouetteBone[],
    color: number,
  ) {
    this.root = root;
    this.bones = bones;
    this.locals = bones.map(({ center, radii }) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(...center),
        new THREE.Quaternion(),
        new THREE.Vector3(...radii),
      ),
    );
    const material = overlayMaterial({
      color,
      transparent: true,
      opacity: OPACITY,
      depthWrite: false,
      depthFunc: THREE.GreaterDepth,
      clippingPlanes: [new THREE.Plane(UP, -FLOOR_CLIP_Y)],
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: THREE.EqualStencilFunc,
      stencilFuncMask: FIGHTER_STENCIL_BIT | SILHOUETTE_PAINTED_BIT,
      stencilWriteMask: SILHOUETTE_PAINTED_BIT,
      stencilZPass: THREE.InvertStencilOp,
    });
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, DETAIL_WIDTH, DETAIL_HEIGHT),
      material,
      bones.length,
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = RENDER_ORDER;
    scene.add(this.mesh);
  }

  /** Shows or hides the silhouette, for tiers that go without. */
  setEnabled(enabled: boolean): void {
    this.mesh.visible = enabled;
  }

  /** Moves the ellipsoids to the joints as posed this frame; allocates nothing. */
  update(): void {
    if (!this.mesh.visible) return;
    this.root.updateWorldMatrix(true, true);
    for (let index = 0; index < this.bones.length; index++) {
      const bone = this.bones[index];
      const local = this.locals[index];
      if (bone === undefined || local === undefined) continue;
      this.mesh.setMatrixAt(index, this.scratch.multiplyMatrices(bone.joint.matrixWorld, local));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Releases the mesh. */
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
