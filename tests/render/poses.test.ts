import { describe, expect, it } from 'vitest';
import { getMove } from '../../src/core/data/moves';
import type { ActiveAttack, FighterAction, FighterState } from '../../src/core/types';
import {
  blendPose,
  fighterAtRest,
  type JointAngles,
  pelvisHeight,
  poseFor,
} from '../../src/render/poses';
import { fighterOf } from '../core/helpers';

const TICK = 37;
const THIGH = 0.3;
const SHIN = 0.3;
const FLAT_CLEARANCE = 0.3;
const PUNCH = getMove('punch');

/** Builds a fighter in the given action with optional field overrides. */
function fighterIn(action: FighterAction, overrides: Partial<FighterState> = {}): FighterState {
  return { ...fighterOf('mody', 500, 1), action, ...overrides };
}

/** Builds a fighter attacking with the given move at the given frame. */
function attacking(moveId: string, frame: number): FighterState {
  const attack: ActiveAttack = {
    moveId,
    frame,
    hasHit: false,
    brokeGuard: false,
    connected: false,
    dirX: 1000,
    dirZ: 0,
  };
  return fighterIn('attack', { attack });
}

const walking = fighterIn('walk', { velocityX: 6 });
const punchActive = attacking('punch', PUNCH.startup);

const EVERY_FIGHTER: ReadonlyArray<[string, FighterState]> = [
  ['idle', fighterIn('idle')],
  ['walk', walking],
  ['jump rising', fighterIn('jump', { velocityY: 20, grounded: false })],
  ['jump falling', fighterIn('jump', { velocityY: -20, grounded: false })],
  ['attack with no attack data', fighterIn('attack')],
  ['hitstun', fighterIn('hitstun', { actionTicks: 14 })],
  ['blockstun', fighterIn('blockstun', { actionTicks: 8 })],
  ['block', fighterIn('block')],
  ['guard broken', fighterIn('guardBroken')],
  ['ko', fighterIn('ko')],
];

describe('poseFor', () => {
  it('leaves attacks to the keyed tracks and shows the guard', () => {
    expect(poseFor(punchActive, TICK)).toEqual(poseFor(fighterIn('attack'), TICK));
  });

  it('reverses the leg swing when walking backward', () => {
    const forward = poseFor(walking, TICK);
    const backward = poseFor({ ...walking, velocityX: -6 }, TICK);
    expect(backward.leftHip).toBeCloseTo(-forward.leftHip);
  });

  it('moves the legs over time while walking', () => {
    expect(poseFor(walking, TICK).leftHip).not.toBeCloseTo(poseFor(walking, TICK + 7).leftHip);
  });

  it('lays the fighter flat on a KO', () => {
    expect(poseFor(fighterIn('ko'), TICK).bodyPitch).toBeLessThan(-1.4);
  });

  it('gives block, blockstun and guard broken three distinct poses', () => {
    const block = poseFor(fighterIn('block'), TICK);
    const blockstun = poseFor(fighterIn('blockstun', { actionTicks: 8 }), TICK);
    const broken = poseFor(fighterIn('guardBroken', { actionTicks: 40 }), TICK);
    expect(blockstun).not.toEqual(block);
    expect(broken).not.toEqual(block);
    expect(broken).not.toEqual(blockstun);
  });

  it.each(EVERY_FIGHTER)('is finite for %s', (_label, fighter) => {
    expect(Object.values(poseFor(fighter, TICK)).every(Number.isFinite)).toBe(true);
  });

  it.each(EVERY_FIGHTER)('is identical across repeat calls for %s', (_label, fighter) => {
    expect(poseFor(fighter, TICK)).toEqual(poseFor(fighter, TICK));
  });
});

describe('blendPose', () => {
  const from: JointAngles = poseFor(fighterIn('idle'), 0);
  const to: JointAngles = poseFor(fighterIn('block'), 0);

  it('returns the endpoints at 0 and 1', () => {
    expect(blendPose(from, to, 0)).toEqual(from);
    expect(blendPose(from, to, 1)).toEqual(to);
  });

  it('interpolates each joint linearly', () => {
    const middle = blendPose(from, to, 0.5);
    expect(middle.rightShoulder).toBeCloseTo((from.rightShoulder + to.rightShoulder) / 2);
  });
});

describe('fighterAtRest', () => {
  it('leaves a fighter alone during the fight', () => {
    expect(fighterAtRest(punchActive, 'fight')).toBe(punchActive);
  });

  it.each(['roundEnd', 'matchEnd', 'intro'] as const)('rests a frozen attacker in %s', (phase) => {
    expect(fighterAtRest(punchActive, phase).action).toBe('idle');
  });

  it('keeps a KO down and an airborne fighter in its air pose', () => {
    const knockedOut = fighterIn('ko');
    const airborne = fighterIn('jump', { grounded: false });
    expect(fighterAtRest(knockedOut, 'roundEnd')).toBe(knockedOut);
    expect(fighterAtRest(airborne, 'roundEnd')).toBe(airborne);
  });
});

describe('pelvisHeight', () => {
  const straight: JointAngles = {
    ...poseFor(fighterIn('ko'), 0),
    bodyPitch: 0,
    leftHip: 0,
    rightHip: 0,
    leftKnee: 0,
    rightKnee: 0,
  };

  it('is the full leg length with straight legs', () => {
    expect(pelvisHeight(straight, THIGH, SHIN, FLAT_CLEARANCE)).toBeCloseTo(THIGH + SHIN);
  });

  it('drops as the knee bends, so the feet stay planted', () => {
    const bent = { ...straight, leftHip: 0.8, rightHip: 0.8, leftKnee: 1.6, rightKnee: 1.6 };
    expect(pelvisHeight(bent, THIGH, SHIN, FLAT_CLEARANCE)).toBeLessThan(THIGH + SHIN);
  });

  it('follows the leg that reaches lowest', () => {
    const oneRaised = { ...straight, rightHip: 1.5 };
    expect(pelvisHeight(oneRaised, THIGH, SHIN, FLAT_CLEARANCE)).toBeCloseTo(THIGH + SHIN);
  });

  it('never drops below the clearance when lying flat', () => {
    const flat = { ...straight, bodyPitch: -Math.PI / 2 };
    expect(pelvisHeight(flat, THIGH, SHIN, FLAT_CLEARANCE)).toBe(FLAT_CLEARANCE);
  });
});
