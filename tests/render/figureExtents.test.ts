import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import {
  CAMERA_MIN_BACK,
  FIGHTER_PAD_X,
  FIGHTER_TOP,
  FrameSubjects,
  frameCamera,
  projectPoint,
} from '../../src/render/cameraFraming';
import { HeadsAheadGate, nearestFirst } from '../../src/render/headsAhead';
import { createRig } from '../../src/render/rig';
import { fighterOf } from '../core/helpers';
import { animate } from './animate';

const ROSTER = Object.keys(FIGHTERS);
const SIDE_ON = Math.PI / 2;
const NO_MARGINS = { top: 0.05, bottom: 0.03, left: 0.04, right: 0.04 };
const PORTRAIT_ASPECT = 390 / 844;

/** The real size of a standing fighter, feet at the origin, with what hangs off the body hidden. */
function standingBox(id: string): THREE.Box3 {
  const rig = createRig(getFighterDef(id).visual);
  rig.applyFrame(animate(fighterOf(id, 800, 1), 0), 0);
  rig.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  rig.root.traverseVisible((node) => {
    if (node instanceof THREE.Mesh) box.expandByObject(node);
  });
  rig.dispose();
  return box;
}

describe('figure extents', () => {
  it.each(ROSTER)('keeps the head of %s under the height framing allows for', (id) => {
    expect(standingBox(id).max.y).toBeLessThanOrEqual(FIGHTER_TOP);
  });

  it.each(ROSTER.filter((id) => id !== 'cockroach'))(
    'keeps the arms of %s within the room framing allows beside a fighter',
    (id) => {
      const box = standingBox(id);
      expect(Math.max(box.max.x, -box.min.x)).toBeLessThanOrEqual(FIGHTER_PAD_X);
    },
  );

  it('keeps the head of a body lying down in frame on a portrait phone', () => {
    const subjects = new FrameSubjects();
    subjects.addFighter(-1, 0);
    subjects.addFighter(1, 0);
    subjects.addLyingBody(1, 0, SIDE_ON);
    subjects.addLyingBody(-1, 0, -SIDE_ON);
    const pose = frameCamera(subjects, PORTRAIT_ASPECT, NO_MARGINS);
    expect(pose.back).toBeGreaterThanOrEqual(CAMERA_MIN_BACK);
    for (const [x, heading] of [
      [1, SIDE_ON],
      [-1, -SIDE_ON],
    ] as const) {
      const headX = x - Math.sin(heading) * FIGHTER_TOP;
      const seen = projectPoint(pose, headX, 0, 0, PORTRAIT_ASPECT);
      expect(Math.abs(seen.x)).toBeLessThanOrEqual(1);
    }
  });
});

describe('nearestFirst', () => {
  it('starts with the asked fighter, then its neighbours on the tiles', () => {
    const roster = Object.values(FIGHTERS);
    const order = nearestFirst(roster, 'gavel').map((def) => def.id);
    const at = roster.findIndex((def) => def.id === 'gavel');
    expect(order[0]).toBe('gavel');
    expect(order.slice(1, 3).sort()).toEqual(
      [roster[at - 1]?.id ?? '', roster[at + 1]?.id ?? ''].sort(),
    );
    expect(new Set(order).size).toBe(roster.length);
  });
});

describe('HeadsAheadGate', () => {
  it('stays shut until the stage has warmed', () => {
    const gate = new HeadsAheadGate();
    expect(gate.mayBuild()).toBe(false);
    gate.open();
    expect(gate.mayBuild()).toBe(true);
  });

  it('stays shut for good once a real match starts, whatever opens it afterwards', () => {
    const gate = new HeadsAheadGate();
    gate.open();
    gate.latchShut();
    expect(gate.mayBuild()).toBe(false);
    gate.open();
    expect(gate.mayBuild()).toBe(false);
  });
});
