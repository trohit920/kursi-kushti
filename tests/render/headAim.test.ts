import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getFighterDef } from '../../src/core/data/fighters';
import { bodyTurnToViewer, leanTakenBack, turnToViewer } from '../../src/render/headAim';
import { createRig } from '../../src/render/rig';
import { fighterOf } from '../core/helpers';
import { animate } from './animate';

const QUARTER_TURN = Math.PI / 2;
/** The furthest a head may turn on its neck, in radians; beyond this it looks broken. */
const NECK_LIMIT = 1;

/** The quaternions of every group in a rig after it has faced the viewer. */
function aimedAfter(id: string, bodyYaw: number): THREE.Quaternion[] {
  const rig = createRig(getFighterDef(id).visual);
  rig.applyFrame(animate(fighterOf(id, 800, 1), 0), 0);
  rig.faceViewer(bodyYaw);
  const turns: THREE.Quaternion[] = [];
  rig.root.traverse((node) => {
    if (node instanceof THREE.Group) turns.push(node.quaternion.clone());
  });
  rig.dispose();
  return turns;
}

describe('turnToViewer', () => {
  it('leaves a head alone when the body already faces the viewer', () => {
    expect(turnToViewer(0)).toBeCloseTo(0);
  });

  it.each([
    [QUARTER_TURN, -1],
    [-QUARTER_TURN, 1],
    [QUARTER_TURN + Math.PI * 2, -1],
  ])('turns a head at body yaw %f back toward the viewer', (yaw, sign) => {
    expect(Math.sign(turnToViewer(yaw))).toBe(sign);
  });

  it.each([3, -3, Math.PI])('keeps a head within what a neck can do at body yaw %f', (yaw) => {
    expect(Math.abs(turnToViewer(yaw))).toBeLessThanOrEqual(NECK_LIMIT);
  });
});

describe('leanTakenBack', () => {
  it('takes back only part of a lean', () => {
    expect(leanTakenBack(0.2)).toBeGreaterThan(0);
    expect(leanTakenBack(0.2)).toBeLessThan(0.2);
  });

  it.each([1.5, -1.5])(
    'does not bend the neck far for a body flat on the floor, lean %f',
    (lean) => {
      expect(Math.abs(leanTakenBack(lean))).toBeLessThan(0.5);
    },
  );
});

describe('faceViewer', () => {
  it('turns the head of a sculpted fighter', () => {
    expect(aimedAfter('mody', QUARTER_TURN)).not.toEqual(aimedAfter('mody', 0));
  });

  it('changes nothing on a fighter with the plain head', () => {
    expect(aimedAfter('cockroach', QUARTER_TURN)).toEqual(aimedAfter('cockroach', 0));
  });
});

describe('bodyTurnToViewer', () => {
  const MOST = 0.6;

  it.each([
    [0, 0],
    [0.3, -0.3],
    [QUARTER_TURN, -MOST],
    [-QUARTER_TURN, MOST],
    [QUARTER_TURN + Math.PI * 2, -MOST],
  ])('turns a body at yaw %f by %f toward the viewer', (yaw, expected) => {
    expect(bodyTurnToViewer(yaw, MOST)).toBeCloseTo(expected);
  });
});
