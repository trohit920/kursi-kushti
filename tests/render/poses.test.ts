import { describe, expect, it } from 'vitest';
import { getMove } from '../../src/core/data/moves';
import { createFighter } from '../../src/core/rounds';
import type { ActiveAttack, FighterAction, FighterState } from '../../src/core/types';
import {
  blendPose,
  fighterAtRest,
  type JointAngles,
  pelvisHeight,
  poseFor,
} from '../../src/render/poses';

const TICK = 37;
const THIGH = 0.3;
const SHIN = 0.3;
const FLAT_CLEARANCE = 0.3;
const PUNCH = getMove('punch');
const KICK = getMove('kick');

/** Builds a fighter in the given action with optional field overrides. */
function fighterIn(action: FighterAction, overrides: Partial<FighterState> = {}): FighterState {
  return { ...createFighter('bhashan', 500, 1), action, ...overrides };
}

/** Builds a fighter attacking with the given move at the given frame. */
function attacking(moveId: string, frame: number): FighterState {
  const attack: ActiveAttack = { moveId, frame, hasHit: false, connected: false };
  return fighterIn('attack', { attack });
}

const walking = fighterIn('walk', { velocityX: 6 });
const punchActive = attacking('punch', PUNCH.startup);
const kickActive = attacking('kick', KICK.startup);

const EVERY_FIGHTER: ReadonlyArray<[string, FighterState]> = [
  ['idle', fighterIn('idle')],
  ['walk', walking],
  ['jump rising', fighterIn('jump', { velocityY: 20, grounded: false })],
  ['jump falling', fighterIn('jump', { velocityY: -20, grounded: false })],
  ['punch', punchActive],
  ['kick', kickActive],
  ['attack with no attack data', fighterIn('attack')],
  ['hitstun', fighterIn('hitstun', { actionTicks: 14 })],
  ['blockstun', fighterIn('blockstun', { actionTicks: 8 })],
  ['block', fighterIn('block')],
  ['guard broken', fighterIn('guardBroken')],
  ['ko', fighterIn('ko')],
];

describe('poseFor', () => {
  it('returns different arm angles for a walk and an active attack frame', () => {
    const walk = poseFor(walking, TICK);
    const punch = poseFor(punchActive, TICK);
    expect(punch.rightShoulder).not.toBeCloseTo(walk.rightShoulder);
    expect(punch.rightElbow).not.toBeCloseTo(walk.rightElbow);
  });

  it('straightens the punching arm out in front during active frames', () => {
    const pose = poseFor(punchActive, TICK);
    expect(pose.rightShoulder).toBeGreaterThan(1);
    expect(pose.rightElbow).toBeLessThan(0.5);
  });

  it('raises the kicking leg in front during active frames', () => {
    const pose = poseFor(kickActive, TICK);
    expect(pose.rightHip).toBeGreaterThan(1);
    expect(pose.rightKnee).toBeLessThan(0.5);
  });

  it('pulls back during startup, away from the strike', () => {
    const startup = poseFor(attacking('punch', PUNCH.startup - 1), TICK);
    expect(startup.rightShoulder).toBeLessThan(poseFor(punchActive, TICK).rightShoulder);
    expect(startup.torsoTwist).toBeLessThan(0);
  });

  it('eases back toward the guard across recovery', () => {
    const recoveryStart = PUNCH.startup + PUNCH.active;
    const early = poseFor(attacking('punch', recoveryStart), TICK);
    const late = poseFor(attacking('punch', recoveryStart + PUNCH.recovery - 1), TICK);
    expect(early.rightShoulder).toBeGreaterThan(late.rightShoulder);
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
  const to: JointAngles = poseFor(punchActive, 0);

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

describe('poseFor specials and supers', () => {
  it.each(['bhashan_special', 'bhashan_super'])(
    'gives finite poses through every phase of %s',
    (moveId) => {
      const move = getMove(moveId);
      const total = move.startup + move.active + move.recovery;
      for (let frame = 0; frame < total; frame++) {
        const pose = poseFor(attacking(moveId, frame), TICK);
        for (const angle of Object.values(pose)) expect(Number.isFinite(angle)).toBe(true);
      }
    },
  );
});

describe('poseFor special and super key poses', () => {
  it.each(['bhashan_special', 'bhashan_super'])(
    'differs between startup and active frames of %s',
    (moveId) => {
      const move = getMove(moveId);
      const startup = poseFor(attacking(moveId, move.startup - 1), TICK);
      const active = poseFor(attacking(moveId, move.startup), TICK);
      expect(startup).not.toEqual(active);
    },
  );

  it('winds up differently for a special, a super and a plain punch', () => {
    const special = getMove('bhashan_special');
    const superMove = getMove('bhashan_super');
    const specialWind = poseFor(attacking('bhashan_special', special.startup - 1), TICK);
    const superWind = poseFor(attacking('bhashan_super', superMove.startup - 1), TICK);
    const punchWind = poseFor(attacking('punch', PUNCH.startup - 1), TICK);
    expect(specialWind).not.toEqual(superWind);
    expect(specialWind).not.toEqual(punchWind);
  });

  it('raises the arms higher in a special windup than in a punch windup', () => {
    const special = getMove('bhashan_special');
    const windup = poseFor(attacking('bhashan_special', special.startup - 1), TICK);
    const punch = poseFor(attacking('punch', PUNCH.startup - 1), TICK);
    expect(windup.leftShoulder).toBeGreaterThan(punch.leftShoulder + 0.5);
  });
});
