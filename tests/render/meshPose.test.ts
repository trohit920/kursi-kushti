import { describe, expect, it } from 'vitest';
import {
  headDownOf,
  limitForwardTuck,
  MESH_HEAD_DOWN_LIMIT,
  MESH_SPINE_BEND_LIMIT,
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
