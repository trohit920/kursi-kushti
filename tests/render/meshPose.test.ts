import { describe, expect, it } from 'vitest';
import {
  ARM_REACH_GAIN,
  GUARD_RAISE,
  guardHeld,
  headDownOf,
  limbReach,
  limitForwardTuck,
  MESH_HEAD_DOWN_LIMIT,
  MESH_SPINE_BEND_LIMIT,
  raiseGuard,
} from '../../src/render/meshPose';
import { GUARD, type JointAngles } from '../../src/render/poses';

/** The shared block pose, as poses.ts holds it (forward body, spine and head). */
const BLOCK_LIKE: JointAngles = {
  ...GUARD,
  bodyPitch: 0.16,
  spineBend: 0.22,
  headPitch: 0.26,
  leftShoulder: 1.15,
  rightShoulder: 1.15,
};
const SLUMP: JointAngles = { ...GUARD, bodyPitch: 0.3, spineBend: 0.55, headPitch: 0.45 };
const KO_FLAT: JointAngles = { ...GUARD, bodyPitch: -Math.PI / 2, spineBend: 0, headPitch: -0.2 };
const PUNCH: JointAngles = { ...GUARD, bodyPitch: 0.26, spineBend: 0.2, headPitch: -0.2 };

describe('limitForwardTuck', () => {
  it.each([
    ['block', BLOCK_LIKE],
    ['slump', SLUMP],
    ['punch', PUNCH],
  ])('keeps the head of a %s pose no lower than the limit', (_name, pose) => {
    const limited = limitForwardTuck(pose);
    expect(headDownOf(limited)).toBeLessThanOrEqual(MESH_HEAD_DOWN_LIMIT + 1e-9);
    expect(limited.spineBend).toBeLessThanOrEqual(MESH_SPINE_BEND_LIMIT);
  });

  it('turns the block pose from a tuck into a head held up', () => {
    expect(headDownOf(BLOCK_LIKE)).toBeGreaterThan(MESH_HEAD_DOWN_LIMIT);
    expect(limitForwardTuck(BLOCK_LIKE).headPitch).toBeLessThan(BLOCK_LIKE.headPitch);
  });

  it.each([
    ['guard', GUARD],
    ['ko', KO_FLAT],
  ])('leaves a %s pose that already shows the face as it is', (_name, pose) => {
    expect(limitForwardTuck(pose)).toEqual(pose);
  });

  it('leaves the arms and legs alone', () => {
    const limited = limitForwardTuck(BLOCK_LIKE);
    expect(limited.leftShoulder).toBe(BLOCK_LIKE.leftShoulder);
    expect(limited.bodyPitch).toBe(BLOCK_LIKE.bodyPitch);
  });

  it('does not change the pose it is given', () => {
    const copy = { ...BLOCK_LIKE };
    limitForwardTuck(BLOCK_LIKE);
    expect(BLOCK_LIKE).toEqual(copy);
  });
});

describe('raiseGuard', () => {
  const BLOCK: JointAngles = { ...BLOCK_LIKE, leftElbow: 2.35, rightElbow: 2.35 };
  const BLOCK_IMPACT: JointAngles = {
    ...BLOCK,
    leftShoulder: 1.4,
    rightShoulder: 1.4,
    leftElbow: 2.1,
    rightElbow: 2.1,
  };

  it('lifts both arms of a block by the full raise', () => {
    expect(guardHeld(BLOCK)).toBe(1);
    const raised = raiseGuard(BLOCK);
    expect(raised.leftShoulder).toBeCloseTo(BLOCK.leftShoulder + GUARD_RAISE);
    expect(raised.rightShoulder).toBeCloseTo(BLOCK.rightShoulder + GUARD_RAISE);
    expect(raised.leftArmSpread).toBeGreaterThan(BLOCK.leftArmSpread);
  });

  it('lifts the arms of a block taking a hit part of the way', () => {
    expect(guardHeld(BLOCK_IMPACT)).toBeGreaterThan(0.3);
    expect(guardHeld(BLOCK_IMPACT)).toBeLessThan(1);
  });

  it.each([
    ['the stance', GUARD],
    ['a punch', { ...GUARD, rightShoulder: 1.62, rightElbow: 0.04, leftShoulder: -0.25 }],
    ['a walk at full swing', { ...GUARD, leftShoulder: 1.55, rightShoulder: -0.15 }],
  ])('leaves %s alone', (_name, pose) => {
    expect(raiseGuard(pose)).toBe(pose);
  });
});

describe('limbReach', () => {
  it('stretches a straight limb swung out level by the full gain', () => {
    expect(limbReach(1.62, 0.04, ARM_REACH_GAIN)).toBeCloseTo(1 + ARM_REACH_GAIN, 5);
  });

  it.each([
    ['guard arm, bent', GUARD.rightShoulder, GUARD.rightElbow],
    ['standing leg', GUARD.rightHip, GUARD.rightKnee],
    ['walking leg at full stride', 0.8, 0.2],
    ['arm swung back', -0.75, 0.1],
  ])('leaves a %s at its length', (_name, swing, bend) => {
    expect(limbReach(swing, bend, ARM_REACH_GAIN)).toBe(1);
  });

  it('grows smoothly with the swing up to level, never past the gain', () => {
    let previous = 1;
    for (let swing = 0; swing <= 1.9; swing += 0.05) {
      const reach = limbReach(swing, 0, ARM_REACH_GAIN);
      expect(reach).toBeGreaterThanOrEqual(previous - 1e-12);
      expect(reach).toBeLessThanOrEqual(1 + ARM_REACH_GAIN);
      previous = reach;
    }
  });

  it.each([2.3, 2.5, 3])('keeps an arm raised overhead (swing %f) at its length', (swing) => {
    expect(limbReach(swing, 0, ARM_REACH_GAIN)).toBe(1);
  });

  it('shrinks back as the limb bends', () => {
    expect(limbReach(1.6, 0.6, ARM_REACH_GAIN)).toBeLessThan(limbReach(1.6, 0.2, ARM_REACH_GAIN));
    expect(limbReach(1.6, 1.5, ARM_REACH_GAIN)).toBe(1);
  });
});
