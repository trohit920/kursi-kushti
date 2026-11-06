import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import type { MoveProp } from '../../src/core/types';
import { placketStations } from '../../src/render/garments';
import { buildMoveProp } from '../../src/render/moveProps';
import { createRig } from '../../src/render/rig';
import { browRoll } from '../../src/render/rigHead';
import { createMaterials } from '../../src/render/rigParts';
import { createToonGradient } from '../../src/render/toon';
import { fighterOf } from '../core/helpers';
import { animate } from './animate';

const ROSTER = Object.keys(FIGHTERS);
/** Two rigs may spend most of the 150k scene budget, and the arena and crowd need their share. */
const MAX_RIG_TRIANGLES = 42000;
const MAX_PROP_DRAW_CALLS = 3;

/** Every prop any fighter brings out. */
const USED_PROPS: readonly MoveProp[] = [
  ...new Set(
    Object.values(FIGHTERS)
      .flatMap((def) => [def.visual.specialProp, def.visual.superProp])
      .filter((prop): prop is MoveProp => prop !== null),
  ),
];

/** Counts meshes and triangles under an object, whether or not they are visible. */
function meshStats(root: THREE.Object3D, visibleOnly: boolean): { meshes: number; tris: number } {
  let meshes = 0;
  let tris = 0;
  const visit = (node: THREE.Object3D): void => {
    if (!(node instanceof THREE.Mesh)) return;
    meshes += 1;
    const index = node.geometry.getIndex();
    const count = index === null ? node.geometry.getAttribute('position').count : index.count;
    tris += Math.trunc(count / 3);
  };
  if (visibleOnly) root.traverseVisible(visit);
  else root.traverse(visit);
  return { meshes, tris };
}

/** Anchors a prop can ride on, standing in for a built body. */
function anchors(): { root: THREE.Group; spine: THREE.Group; rightHand: THREE.Group } {
  return { root: new THREE.Group(), spine: new THREE.Group(), rightHand: new THREE.Group() };
}

/** A fighter partway through a move. */
function inMove(id: string, moveId: string, frame: number) {
  const attack = {
    moveId,
    frame,
    hasHit: false,
    connected: false,
    brokeGuard: false,
    dirX: 1000,
    dirZ: 0,
  };
  return { ...fighterOf(id, 800, 1), action: 'attack' as const, attack };
}

describe('faces and fronts', () => {
  it.each([1, -1] as const)('slopes an angry brow down toward the nose on side %s', (side) => {
    const roll = browRoll(side, 0.42);
    const outerEndRise = side * Math.sin(roll);
    expect(outerEndRise).toBeGreaterThan(0);
  });

  it.each(ROSTER)('seats every shirt button of %s on the front of its torso', (id) => {
    const { visual } = getFighterDef(id);
    const stations = placketStations(visual);
    if (visual.worn.includes('teeShirt')) {
      expect(stations).toEqual([]);
      return;
    }
    expect(stations.length).toBeGreaterThan(0);
    const halfDepth = (visual.torsoWidth / 100) * 0.5 * 0.82;
    for (const { y, z } of stations) {
      expect(z).toBeGreaterThan(halfDepth * 0.5);
      expect(z).toBeLessThanOrEqual(halfDepth + 0.001);
      expect(y).toBeLessThan(visual.torsoHeight / 100);
      expect(y).toBeGreaterThan(0);
    }
  });
});

describe('move props', () => {
  it.each(USED_PROPS)('builds %s within its draw calls', (prop) => {
    const materials = createMaterials(createToonGradient());
    const built = buildMoveProp(prop, anchors(), materials);
    const { meshes } = meshStats(built.group, false);
    expect(meshes).toBeGreaterThan(0);
    expect(meshes).toBeLessThanOrEqual(MAX_PROP_DRAW_CALLS);
    expect(() => built.update?.(0.5)).not.toThrow();
  });

  it.each(ROSTER)('keeps %s within its triangle budget with every prop built', (id) => {
    const rig = createRig(getFighterDef(id).visual);
    expect(meshStats(rig.root, false).tris).toBeLessThanOrEqual(MAX_RIG_TRIANGLES);
    rig.dispose();
  });

  it.each([
    ['ribbon', 'giantScissors'],
    ['gavel', 'gavel'],
    ['mody', 'megaphone'],
  ])('puts the belt copy of %s away while the hand holds the %s', (id, prop) => {
    const def = getFighterDef(id);
    const rig = createRig(def.visual);
    const standing = animate(fighterOf(id, 800, 1), 0);
    rig.applyFrame(standing, 0);
    const atRest = meshStats(rig.root, true).meshes;
    const frame = animate(inMove(id, def.specialMoveId, getMove(def.specialMoveId).startup), 0);
    expect(frame.cue?.prop).toBe(prop);
    rig.applyFrame(frame, 0);
    expect(meshStats(rig.root, true).meshes).toBe(atRest);
    rig.dispose();
  });
});
