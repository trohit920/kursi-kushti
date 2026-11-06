import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import { FINISH_ATTRIBUTE, SCATTER_ATTRIBUTE } from '../../src/render/figureMaterial';
import { createRig } from '../../src/render/rig';
import { fighterOf } from '../core/helpers';
import { animate } from './animate';

const ROSTER = Object.keys(FIGHTERS);
/** Two of these, an arena, the crowd and the effects must fit under 150 draw calls. */
const MAX_RIG_DRAW_CALLS = 34;
const MAX_SILHOUETTE_BONES = 12;

/** Counts the meshes that would be drawn right now. */
function visibleMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverseVisible((node) => {
    if (node instanceof THREE.Mesh) count += 1;
  });
  return count;
}

/** Ids of the meshes that would be drawn right now. */
function visibleMeshIds(root: THREE.Object3D): Set<string> {
  const ids = new Set<string>();
  root.traverseVisible((node) => {
    if (node instanceof THREE.Mesh) ids.add(node.uuid);
  });
  return ids;
}

describe('createRig', () => {
  it.each(ROSTER)('keeps %s within its share of the draw-call budget', (id) => {
    const rig = createRig(getFighterDef(id).visual);
    rig.applyFrame(animate(fighterOf(id, 800, 1), 0), 0);
    expect(visibleMeshes(rig.root)).toBeLessThanOrEqual(MAX_RIG_DRAW_CALLS);
    rig.dispose();
  });

  it.each(ROSTER)('keeps %s within budget with its super prop out', (id) => {
    const def = getFighterDef(id);
    const rig = createRig(def.visual);
    const attack = {
      moveId: def.superMoveId,
      frame: 62,
      hasHit: false,
      brokeGuard: false,
      connected: false,
      dirX: 1000,
      dirZ: 0,
    };
    const fighter = { ...fighterOf(id, 800, 1), action: 'attack' as const, attack };
    rig.applyFrame(animate(fighter, 0), 0);
    expect(visibleMeshes(rig.root)).toBeLessThanOrEqual(MAX_RIG_DRAW_CALLS);
    rig.dispose();
  });

  it.each(ROSTER)('gives every lit part of %s a finish, so no surface shades as a mirror', (id) => {
    const rig = createRig(getFighterDef(id).visual);
    rig.root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (!(node.material instanceof THREE.MeshStandardMaterial)) return;
      expect(node.geometry.getAttribute(FINISH_ATTRIBUTE)).toBeDefined();
      expect(node.geometry.getAttribute(SCATTER_ATTRIBUTE)).toBeDefined();
    });
    rig.dispose();
  });

  it.each(ROSTER)('keeps the silhouette of %s small, on joints of its own body', (id) => {
    const rig = createRig(getFighterDef(id).visual);
    expect(rig.silhouette.length).toBeLessThanOrEqual(MAX_SILHOUETTE_BONES);
    for (const bone of rig.silhouette) {
      let top = bone.joint;
      while (top.parent !== null) top = top.parent;
      expect(top).toBe(rig.root);
      expect(Math.min(...bone.radii)).toBeGreaterThan(0);
    }
    rig.dispose();
  });

  it('swaps the belt megaphone for the hand one while the orator uses it, and back', () => {
    const def = getFighterDef('mody');
    const rig = createRig(def.visual);
    const standing = animate(fighterOf('mody', 800, 1), 0);
    rig.applyFrame(standing, 0);
    const atRest = visibleMeshIds(rig.root);
    const attack = {
      moveId: def.specialMoveId,
      frame: 30,
      hasHit: false,
      brokeGuard: false,
      connected: false,
      dirX: 1000,
      dirZ: 0,
    };
    const fighter = { ...fighterOf('mody', 800, 1), action: 'attack' as const, attack };
    rig.applyFrame(animate(fighter, 0), 0);
    const inUse = visibleMeshIds(rig.root);
    expect(inUse.size).toBe(atRest.size);
    expect([...inUse].filter((id) => !atRest.has(id)).length).toBeGreaterThan(0);
    rig.applyFrame(standing, 0);
    expect(visibleMeshIds(rig.root)).toEqual(atRest);
    rig.dispose();
  });

  it('squashes about the feet while keeping volume', () => {
    const rig = createRig(getFighterDef('rahool').visual);
    const frame = animate(fighterOf('rahool', 800, 1), 0);
    rig.applyFrame({ ...frame, squash: 0.81 }, 0);
    expect(rig.root.scale.y).toBeCloseTo(0.81);
    expect(rig.root.scale.x * rig.root.scale.y * rig.root.scale.z).toBeCloseTo(1);
    expect(rig.root.position.y).toBe(0);
    rig.dispose();
  });
});
