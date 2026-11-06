import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getFighterDef } from '../../src/core/data/fighters';
import { ItemsView } from '../../src/render/itemsView';
import { createRig } from '../../src/render/rig';
import { FIGHTER_STENCIL_BIT, SILHOUETTE_PAINTED_BIT, XraySilhouette } from '../../src/render/xray';

/** Every standard material under a node. */
function figureMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const found: THREE.MeshStandardMaterial[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial) {
      found.push(node.material);
    }
  });
  return found;
}

describe('x-ray stencil', () => {
  it('keeps the fighter tag and the painted mark in separate bits', () => {
    expect(FIGHTER_STENCIL_BIT & SILHOUETTE_PAINTED_BIT).toBe(0);
  });

  it('tags every fighter in the same bit, writing no other', () => {
    for (const id of ['mody', 'rahool']) {
      const rig = createRig(getFighterDef(id).visual);
      for (const material of figureMaterials(rig.root)) {
        expect(material.stencilWrite).toBe(true);
        expect(material.stencilRef).toBe(FIGHTER_STENCIL_BIT);
        expect(material.stencilWriteMask).toBe(FIGHTER_STENCIL_BIT);
        expect(material.stencilZPass).toBe(THREE.ReplaceStencilOp);
      }
      rig.dispose();
    }
  });

  it('draws only where no fighter is on top and nothing is painted yet', () => {
    const rig = createRig(getFighterDef('mody').visual);
    const silhouette = new XraySilhouette(new THREE.Scene(), rig.root, rig.silhouette, 0xff0000);
    const material = silhouette.mesh.material as THREE.MeshBasicMaterial;
    expect(material.stencilFunc).toBe(THREE.EqualStencilFunc);
    expect(material.stencilRef).toBe(0);
    expect(material.stencilFuncMask).toBe(FIGHTER_STENCIL_BIT | SILHOUETTE_PAINTED_BIT);
    expect(material.stencilWriteMask).toBe(SILHOUETTE_PAINTED_BIT);
    expect(material.stencilZPass).toBe(THREE.InvertStencilOp);
    silhouette.dispose();
    rig.dispose();
  });

  it('counts a carried prop as the fighter, and a prop on the floor as an occluder', () => {
    const hand = new THREE.Group();
    const scene = new THREE.Scene();
    const view = new ItemsView(scene, [hand, new THREE.Group()]);
    for (const material of figureMaterials(hand)) expect(material.stencilWrite).toBe(true);
    expect(figureMaterials(hand).length).toBeGreaterThan(0);
    for (const material of figureMaterials(scene)) expect(material.stencilWrite).toBe(false);
    view.dispose();
  });
});
