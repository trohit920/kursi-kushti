import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ARENA_DEPTH, ARENA_WIDTH } from '../../src/core/constants';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import type { NoMansRules, TlcRules } from '../../src/core/modes/modeTypes';
import { safeRectAt } from '../../src/core/modes/noMans';
import { ITEM_FLOOR_CAP } from '../../src/core/modes/tlc';
import { riseKoAge } from '../../src/render/animations';
import {
  FrameSubjects,
  frameCamera,
  projectPoint,
  safeFrameFor,
} from '../../src/render/cameraFraming';
import { ItemsView } from '../../src/render/itemsView';
import { ModeView } from '../../src/render/modeView';
import { createRig } from '../../src/render/rig';
import { SafeFloorView } from '../../src/render/safeFloorView';
import { worldToSceneX, worldToSceneZ } from '../../src/render/viewMath';
import { fighterOf } from '../core/helpers';
import { animate } from './animate';

/** Draw budget of everything TLC can show at once: a full floor and both hands full. */
const TLC_MAX_DRAW_CALLS = 24;
const TLC_MAX_TRIANGLES = 12000;
/** Draw budget of the safe floor's markings. */
const FLOOR_DRAW_CALLS = 4;
const FULL_FLOOR: TlcRules = {
  kind: 'tlc',
  items: [
    { id: 1, kind: 'chair', x: 300, z: 200 },
    { id: 2, kind: 'ladder', x: 600, z: 300 },
    { id: 3, kind: 'table', x: 900, z: 400 },
    { id: 4, kind: 'table', x: 1200, z: 600 },
  ],
  held: [
    { kind: 'chair', hitsLeft: 3 },
    { kind: 'ladder', hitsLeft: 1 },
  ],
  ticksToSpawn: 100,
  nextItemId: 5,
};

/** Points the camera is asked to keep in view for one floor item. */
const ITEM_FRAME_POINTS = 3;
const NEAR_ITEM_INSET = 120;
const WIDTH = 1280;
const HEIGHT = 720;
const ASPECT = WIDTH / HEIGHT;
/** Table size as drawn, with its ring. */
const TABLE_DRAWN_WIDTH = 2;
const TABLE_DRAWN_DEPTH = 2;
const WALK_TICKS_CHECKED = 120;
/** The floor, in scene units. */
const FLOOR_Y = 0;

/** Counts the draw calls and triangles of everything visible under a node. */
function visibleCost(root: THREE.Object3D): { calls: number; triangles: number } {
  let calls = 0;
  let triangles = 0;
  const walk = (node: THREE.Object3D): void => {
    if (!node.visible) return;
    if (node instanceof THREE.Mesh) {
      calls += 1;
      const geometry = node.geometry as THREE.BufferGeometry;
      const count = geometry.getIndex()?.count ?? geometry.getAttribute('position').count;
      triangles += count / 3;
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  return { calls, triangles };
}

/** Two groups standing in for the fists. */
function fists(): [THREE.Group, THREE.Group] {
  return [new THREE.Group(), new THREE.Group()];
}

describe('ItemsView', () => {
  it('shows one prop per floor item at its spot, from a pool that does not grow', () => {
    const scene = new THREE.Scene();
    const view = new ItemsView(scene, fists());
    const before = scene.children[0]?.children.length;
    view.sync(FULL_FLOOR, [false, false]);
    view.sync(FULL_FLOOR, [false, false]);
    const props = scene.children[0]?.children ?? [];
    expect(props.length).toBe(before);
    expect(props.length).toBe(3 * ITEM_FLOOR_CAP);
    expect(props.filter((prop) => prop.visible)).toHaveLength(FULL_FLOOR.items.length);
    view.sync({ ...FULL_FLOOR, items: [] }, [false, false]);
    expect(props.filter((prop) => prop.visible)).toHaveLength(0);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('centres each floor prop on its item, so the ring and the prop agree', () => {
    const MAX_OFF_CENTRE = 0.5;
    for (const kind of ['chair', 'ladder', 'table'] as const) {
      const scene = new THREE.Scene();
      const view = new ItemsView(scene, fists());
      const item = { id: 2, kind, x: 800, z: 450 };
      view.sync({ ...FULL_FLOOR, items: [item] }, [false, false]);
      scene.updateMatrixWorld(true);
      const prop = scene.children[0]?.children.find((child) => child.visible);
      expect(prop).toBeDefined();
      const centre = new THREE.Box3()
        .setFromObject(prop as THREE.Object3D)
        .getCenter(new THREE.Vector3());
      expect(Math.hypot(centre.x, centre.z)).toBeLessThan(MAX_OFF_CENTRE);
      view.dispose();
    }
  });

  it('holds a carried prop out to the side, so the big heads do not hide it', () => {
    const hands = fists();
    const view = new ItemsView(new THREE.Scene(), hands);
    view.sync(FULL_FLOOR, [false, false]);
    hands[0].updateMatrixWorld(true);
    const prop = hands[0].children.find((child) => child.visible) as THREE.Object3D;
    const centre = new THREE.Box3().setFromObject(prop).getCenter(new THREE.Vector3());
    expect(centre.x).toBeLessThan(-0.2);
    view.dispose();
  });

  it.each(Object.keys(FIGHTERS))('keeps a chair carried by %s above the floor at a walk', (id) => {
    const rig = createRig(getFighterDef(id).visual);
    const hands: [THREE.Group, THREE.Group] = [rig.rightHand, new THREE.Group()];
    const view = new ItemsView(new THREE.Scene(), hands);
    view.sync({ ...FULL_FLOOR, items: [], held: [{ kind: 'chair', hitsLeft: 3 }, null] }, [
      false,
      false,
    ]);
    const chair = rig.rightHand.children.find((child) => child.visible) as THREE.Object3D;
    const box = new THREE.Box3();
    const walker = { ...fighterOf(id, ARENA_WIDTH / 2, 1), action: 'walk' as const };
    for (let tick = 0; tick < WALK_TICKS_CHECKED; tick++) {
      rig.applyFrame(animate(walker, tick), tick);
      rig.root.updateMatrixWorld(true);
      expect(box.setFromObject(chair).min.y).toBeGreaterThanOrEqual(FLOOR_Y);
    }
    view.dispose();
    rig.dispose();
  });

  it('stays inside its draw budget with everything out', () => {
    const scene = new THREE.Scene();
    const hands = fists();
    const view = new ItemsView(scene, hands);
    view.sync(FULL_FLOOR, [false, false]);
    const floor = visibleCost(scene);
    const held = [visibleCost(hands[0]), visibleCost(hands[1])];
    const calls = floor.calls + (held[0]?.calls ?? 0) + (held[1]?.calls ?? 0);
    const triangles = floor.triangles + (held[0]?.triangles ?? 0) + (held[1]?.triangles ?? 0);
    expect(calls).toBeLessThanOrEqual(TLC_MAX_DRAW_CALLS);
    expect(triangles).toBeLessThanOrEqual(TLC_MAX_TRIANGLES);
    view.dispose();
  });

  it('carries the item in the fist only, and takes it away for a move of its own', () => {
    const hands = fists();
    const view = new ItemsView(new THREE.Scene(), hands);
    view.sync(FULL_FLOOR, [false, false]);
    expect(hands[0].children.filter((prop) => prop.visible)).toHaveLength(1);
    expect(hands[1].children.filter((prop) => prop.visible)).toHaveLength(1);
    view.sync(FULL_FLOOR, [true, false]);
    expect(hands[0].children.filter((prop) => prop.visible)).toHaveLength(0);
    view.sync({ ...FULL_FLOOR, held: [null, null] }, [false, false]);
    expect(hands[1].children.filter((prop) => prop.visible)).toHaveLength(0);
    view.dispose();
    expect(hands[0].children).toHaveLength(0);
    expect(hands[1].children).toHaveLength(0);
  });

  it('leaves every joint of a real rig where the frame put it when an item is held', () => {
    const rig = createRig(getFighterDef('mody').visual);
    const joints = (): number[] => {
      const out: number[] = [];
      rig.root.traverse((node) => {
        if (node instanceof THREE.Group)
          out.push(node.rotation.x, node.rotation.y, node.rotation.z);
      });
      return out;
    };
    const scene = new THREE.Scene();
    const before = joints();
    const view = new ItemsView(scene, [rig.rightHand, new THREE.Group()]);
    view.sync(FULL_FLOOR, [false, false]);
    const heldChair = rig.rightHand.children.at(-2);
    expect(heldChair?.visible).toBe(true);
    view.dispose();
    expect(joints()).toEqual(before);
    rig.dispose();
  });
});

describe('SafeFloorView', () => {
  const rules: NoMansRules = {
    kind: 'nomans',
    step: 0,
    ticksToStep: 900,
    safe: safeRectAt(0),
    warning: null,
  };

  it('marks nothing on the untouched floor', () => {
    const scene = new THREE.Scene();
    const view = new SafeFloorView(scene, () => false);
    view.sync(rules, 10);
    expect(visibleCost(scene).calls).toBe(0);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('shows the warning before the first step, and all four rings at most', () => {
    const scene = new THREE.Scene();
    const view = new SafeFloorView(scene, () => false);
    view.sync({ ...rules, warning: safeRectAt(1) }, 10);
    expect(visibleCost(scene).calls).toBe(2);
    view.sync({ ...rules, step: 2, safe: safeRectAt(2), warning: safeRectAt(3) }, 11);
    expect(visibleCost(scene).calls).toBe(FLOOR_DRAW_CALLS);
    view.sync({ ...rules, step: 3, safe: safeRectAt(3) }, 12);
    expect(visibleCost(scene).calls).toBe(2);
    view.dispose();
  });
});

describe('ModeView', () => {
  it('asks the camera for items, and for the floor once it moves, and nothing in classic', () => {
    const view = new ModeView(new THREE.Scene(), fists(), () => false);
    const wanted = new FrameSubjects();
    view.frame({ kind: 'classic' }, wanted, []);
    expect(wanted.count).toBe(0);
    view.frame(
      { kind: 'nomans', step: 0, ticksToStep: 900, safe: safeRectAt(0), warning: null },
      wanted,
      [],
    );
    expect(wanted.count).toBe(0);
    view.frame(
      { kind: 'nomans', step: 1, ticksToStep: 900, safe: safeRectAt(1), warning: null },
      wanted,
      [],
    );
    expect(wanted.count).toBe(4);
    wanted.clear();
    view.frame(FULL_FLOOR, wanted, []);
    expect(wanted.count).toBe(FULL_FLOOR.items.length * ITEM_FRAME_POINTS);
  });

  it('frames a table by its reach, so one by the near edge does not crop', () => {
    const view = new ModeView(new THREE.Scene(), fists(), () => false);
    const wanted = new FrameSubjects();
    wanted.addFighter(0, 0);
    wanted.addFighter(1, 0);
    const nearEdge = ARENA_DEPTH - NEAR_ITEM_INSET;
    const table = { id: 1, kind: 'table', x: ARENA_WIDTH / 2, z: nearEdge } as const;
    view.frame({ ...FULL_FLOOR, items: [table] }, wanted, []);
    const pose = frameCamera(wanted, ASPECT, safeFrameFor(WIDTH, HEIGHT, false));
    const x = worldToSceneX(table.x);
    const z = worldToSceneZ(table.z);
    for (const sideX of [-1, 1]) {
      const seen = projectPoint(
        pose,
        x + (sideX * TABLE_DRAWN_WIDTH) / 2,
        0,
        z + TABLE_DRAWN_DEPTH / 2,
        ASPECT,
      );
      expect(seen.y).toBeGreaterThan(-1);
      expect(Math.abs(seen.x)).toBeLessThan(1);
    }
  });

  it('keeps the whole of a fighter flat on the floor in view', () => {
    const view = new ModeView(new THREE.Scene(), fists(), () => false);
    const wanted = new FrameSubjects();
    const standing = {
      falls: 0,
      countTicks: 0,
      downTicks: 0,
      presses: 0,
      riseTicks: 0,
      graceTicks: 0,
    };
    const down = { ...standing, falls: 1, countTicks: 300, downTicks: 300 };
    const fighters = [
      { x: 800, z: 450, facingX: 1000, facingZ: 0, action: 'idle' },
      { x: 900, z: 450, facingX: -1000, facingZ: 0, action: 'ko' },
    ] as const;
    view.frame({ kind: 'lastman', sides: [standing, down] }, wanted, fighters);
    expect(wanted.count).toBe(1);
  });

  it('builds nothing for rules with no scenery', () => {
    const scene = new THREE.Scene();
    const view = new ModeView(scene, fists(), () => false);
    view.sync({ kind: 'classic' }, 1, [false, false]);
    view.sync(
      {
        kind: 'lastman',
        sides: [
          { falls: 0, countTicks: 0, downTicks: 0, presses: 0, riseTicks: 0, graceTicks: 0 },
          { falls: 0, countTicks: 0, downTicks: 0, presses: 0, riseTicks: 0, graceTicks: 0 },
        ],
      },
      1,
      [false, false],
    );
    expect(scene.children).toHaveLength(0);
    view.dispose();
  });
});

describe('riseKoAge', () => {
  it('plays the flop backward, from the start of the slam to standing', () => {
    expect(riseKoAge(0, 40)).toBe(0);
    expect(riseKoAge(20, 40)).toBeLessThan(riseKoAge(40, 40));
    expect(riseKoAge(40, 40)).toBeGreaterThan(0);
  });
});
