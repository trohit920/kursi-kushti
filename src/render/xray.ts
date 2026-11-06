/**
 * A hidden fighter's silhouette: a tinted second pass that draws only where something in front covers
 * that fighter. It is a few instanced ellipsoids on the fighter's joints, so it costs one draw call and
 * very few triangles. The stencil keeps it off the fighter's own pixels and paints each pixel only once,
 * which leaves a flat tint rather than a stack of overlapping blobs.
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

const OPACITY = 0.3;
const DETAIL_WIDTH = 10;
const DETAIL_HEIGHT = 7;
/** Draws after the feet rings. */
const RENDER_ORDER = 7;
/** Cut just above the floor, so the rounded bottom of a shin never shows through it. */
const FLOOR_CLIP_Y = 0.02;
const UP = new THREE.Vector3(0, 1, 0);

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
    stencilReference: number,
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
      stencilRef: stencilReference,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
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
