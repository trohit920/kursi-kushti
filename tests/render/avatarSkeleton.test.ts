import { describe, expect, it } from 'vitest';
import { avatarOf, CARICATURE_LANDMARKS } from '../../src/render/avatarCatalog';
import {
  boundsOf,
  depthCentreNear,
  fitToHeight,
  lyingClearance,
} from '../../src/render/avatarGeometry';
import {
  BONE_NAMES,
  BONE_PARENT,
  boneIndex,
  computeSkinWeights,
  distanceToSegment,
  fitJoints,
  INFLUENCES,
  type SkinBlend,
  skinSegments,
  strongest,
  type Vec3,
  vertexWeights,
} from '../../src/render/avatarSkeleton';

const BOUNDS = {
  min: [-1, 0, -0.2] as [number, number, number],
  max: [1, 4, 0.2] as [number, number, number],
};
const HEIGHT = 4;
const FLAT_DEPTH = (): number => 0;
const BLEND: SkinBlend = {
  neckY: 0.45 * HEIGHT,
  neckBand: 0.03 * HEIGHT,
  softness: 0.012 * HEIGHT,
};

/** The weight a vertex gives one bone. */
function weightOf(point: Vec3, bone: (typeof BONE_NAMES)[number]): number {
  const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, FLAT_DEPTH);
  const segments = skinSegments(joints, CARICATURE_LANDMARKS, HEIGHT);
  return vertexWeights(point, segments, BLEND)[boneIndex(bone)] ?? 0;
}

describe('the bone list', () => {
  it('names every parent before its child', () => {
    BONE_NAMES.forEach((name, index) => {
      const parent = BONE_PARENT[name];
      if (parent !== null) expect(BONE_NAMES.indexOf(parent)).toBeLessThan(index);
    });
  });
});

describe('avatarOf', () => {
  it.each([
    'mody',
    'shaw',
    'rahool',
    'gavel',
    'akhil',
    'kejri',
    'tez',
    'palti',
    'maya',
    'cyber',
    'camera',
    'anna',
  ])('has a model for %s', (id) => {
    expect(avatarOf(id)?.path).toBe(`models/${id}.glb`);
  });

  it.each(['ribbon', 'cockroach', 'toString', 'custom-1'])('has none for %s', (id) => {
    expect(avatarOf(id)).toBeNull();
  });
});

describe('fitJoints', () => {
  it('places landmarks as shares of the bounds, mirrored for the right side', () => {
    const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, FLAT_DEPTH);
    expect(joints.leftArm.root[0]).toBeCloseTo(CARICATURE_LANDMARKS.shoulder.x);
    expect(joints.rightArm.root[0]).toBeCloseTo(-CARICATURE_LANDMARKS.shoulder.x);
    expect(joints.neck[1]).toBeCloseTo(CARICATURE_LANDMARKS.neck.y * HEIGHT);
    expect(joints.pelvis[1]).toBeCloseTo(CARICATURE_LANDMARKS.hip.y * HEIGHT);
    expect(joints.headTop[1]).toBeGreaterThan(joints.neck[1]);
  });

  it('takes each joint depth from the model', () => {
    const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, (x) => x * 0.1);
    expect(joints.leftArm.bend[2]).toBeCloseTo(CARICATURE_LANDMARKS.elbow.x * 0.1);
  });
});

describe('distanceToSegment', () => {
  it.each([
    [[0, 1, 0], 1],
    [[0, 0, 1], 1],
    [[3, 0, 0], 1],
    [[-1, 0, 0], 1],
  ] as const)('measures %j as %f from the segment x 0..2', (point, expected) => {
    expect(distanceToSegment(point, [0, 0, 0], [2, 0, 0])).toBeCloseTo(expected);
  });
});

describe('vertexWeights', () => {
  it('gives the top of the head wholly to the head', () => {
    expect(weightOf([0, 3.8, 0], 'head')).toBeCloseTo(1);
  });

  it('gives a hand to its forearm, not the thigh below it', () => {
    const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, FLAT_DEPTH);
    const wrist = joints.leftArm.end;
    expect(weightOf(wrist, 'leftElbow')).toBeGreaterThan(0.9);
    expect(weightOf(wrist, 'leftHip')).toBeLessThan(0.05);
  });

  it('splits a vertex at the elbow between upper arm and forearm', () => {
    const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, FLAT_DEPTH);
    const elbow = joints.leftArm.bend;
    const upper = weightOf(elbow, 'leftShoulder');
    const fore = weightOf(elbow, 'leftElbow');
    expect(upper).toBeGreaterThan(0.3);
    expect(fore).toBeGreaterThan(0.3);
  });

  it('keeps the left side off the right side bones', () => {
    const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, FLAT_DEPTH);
    expect(weightOf(joints.leftLeg.bend, 'rightKnee')).toBeLessThan(0.01);
    expect(weightOf(joints.leftArm.bend, 'rightElbow')).toBeLessThan(0.01);
  });

  it('keeps an arm above the neck off the head', () => {
    const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, FLAT_DEPTH);
    const shoulder = joints.leftArm.root;
    const raised: Vec3 = [shoulder[0] + 0.05, BLEND.neckY + BLEND.neckBand * 2, shoulder[2]];
    const segments = skinSegments(
      { ...joints, leftArm: { ...joints.leftArm, bend: raised } },
      CARICATURE_LANDMARKS,
      HEIGHT,
    );
    expect(vertexWeights(raised, segments, BLEND)[boneIndex('head')]).toBeLessThan(0.3);
  });
});

describe('vertexWeights with cloth below the hips', () => {
  const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, FLAT_DEPTH);
  const segments = skinSegments(joints, CARICATURE_LANDMARKS, HEIGHT);
  const hipY = joints.pelvis[1];
  const kneeY = joints.rightLeg.bend[1];
  const hipX = joints.rightLeg.root[0];
  const CLOTH: SkinBlend = {
    ...BLEND,
    hipCloth: { hipY, kneeY, centreX: joints.pelvis[0], halfWidth: Math.abs(hipX) },
  };
  const at = (point: Vec3, blend: SkinBlend) => vertexWeights(point, segments, blend);
  const below = (share: number): number => hipY - (hipY - kneeY) * share;
  const bone = (weights: number[], name: (typeof BONE_NAMES)[number]) =>
    weights[boneIndex(name)] ?? 0;

  it('holds cloth below the hips to the spine without it, the fault behind the kick blade', () => {
    expect(bone(at([hipX, below(0.5), 0.15], BLEND), 'spine')).toBeGreaterThan(0.5);
  });

  it('takes cloth below the hips off the spine', () => {
    expect(bone(at([hipX, below(0.5), 0.15], CLOTH), 'spine')).toBe(0);
  });

  it('shares cloth just under the hips between the pelvis and both legs', () => {
    const weights = at([hipX, below(0.1), 0.15], CLOTH);
    expect(bone(weights, 'pelvis')).toBeGreaterThan(0.3);
    expect(bone(weights, 'leftHip')).toBeGreaterThan(0.15);
    expect(bone(weights, 'rightHip')).toBeGreaterThan(0.15);
  });

  it('hands cloth to its own leg toward the knee', () => {
    const near = at([hipX, below(0.95), 0.15], CLOTH);
    expect(bone(near, 'rightHip') + bone(near, 'rightKnee')).toBeGreaterThan(0.8);
    expect(bone(near, 'leftHip')).toBeLessThan(0.1);
  });

  it.each([
    ['on the chest', [0, 1.4, 0.1] as Vec3],
    ['on an arm', [0.84, 1.04, 0] as Vec3],
    ['at the hip line', [0.1, 0.69, 0.1] as Vec3],
  ])('changes nothing %s', (_name, point) => {
    const plain = at(point, BLEND);
    at(point, CLOTH).forEach((weight, index) => {
      expect(weight).toBeCloseTo(plain[index] ?? 0, 9);
    });
  });

  it.each([0.1, 0.5, 0.9, 1.5])('keeps the weights summing to one at %f of the thigh', (share) => {
    const weights = at([-0.1, below(share), 0.1], CLOTH);
    expect(weights.reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1, 9);
  });
});

describe('strongest', () => {
  it('keeps four influences that sum to one', () => {
    const { bones, shares } = strongest([0.1, 0.4, 0.05, 0.2, 0.15, 0.1]);
    expect(bones).toEqual([1, 3, 4, 0]);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
  });
});

describe('computeSkinWeights', () => {
  it('writes four normalised influences per vertex', () => {
    const positions = Float32Array.from([0, 3.8, 0, 0.84, 1.04, 0, 0.2, 0.3, 0]);
    const joints = fitJoints(CARICATURE_LANDMARKS, BOUNDS, FLAT_DEPTH);
    const skin = computeSkinWeights(
      positions,
      skinSegments(joints, CARICATURE_LANDMARKS, HEIGHT),
      BLEND,
    );
    expect(skin.indices.length).toBe(3 * INFLUENCES);
    for (let vertex = 0; vertex < 3; vertex += 1) {
      const sum = [0, 1, 2, 3].reduce((total, k) => total + (skin.weights[vertex * 4 + k] ?? 0), 0);
      expect(sum).toBeCloseTo(1);
    }
    expect(skin.indices[0]).toBe(boneIndex('head'));
  });
});

describe('fitToHeight', () => {
  const positions = Float32Array.from([0, 0, 0.1, 0.5, 2, -0.1]);
  const normals = Float32Array.from([0, 0, 1, Math.SQRT1_2, 0, Math.SQRT1_2]);

  it('scales to the height and stretches the depth', () => {
    const fitted = fitToHeight(positions, normals, 4, 1.6);
    const { min, max } = boundsOf(fitted.positions);
    expect(max[1] - min[1]).toBeCloseTo(4);
    expect(max[0]).toBeCloseTo(1);
    expect(max[2]).toBeCloseTo(0.1 * 2 * 1.6);
  });

  it('keeps normals of unit length, leaning toward the sides', () => {
    const fitted = fitToHeight(positions, normals, 4, 2);
    const turned = fitted.normals ?? new Float32Array(0);
    expect(Math.hypot(turned[3] ?? 0, turned[4] ?? 0, turned[5] ?? 0)).toBeCloseTo(1);
    expect(turned[3] ?? 0).toBeGreaterThan(turned[5] ?? 0);
    expect(turned[2]).toBeCloseTo(1);
  });
});

describe('depthCentreNear', () => {
  const positions = Float32Array.from([0, 1, 0.2, 0, 1, -0.1, 5, 5, 3]);

  it('takes the middle of the depth of nearby vertices', () => {
    expect(depthCentreNear(positions, 0, 1, 0.5)).toBeCloseTo(0.05);
  });

  it('falls back to the whole model when nothing is near', () => {
    expect(depthCentreNear(positions, -9, -9, 0.5)).toBeCloseTo(1.45);
  });
});

describe('lyingClearance', () => {
  it('lifts nothing while upright, so a deep model keeps its feet on the floor in the stance', () => {
    expect(lyingClearance(1.2, 0)).toBe(0);
  });

  it.each([Math.PI / 2, -Math.PI / 2])(
    'gives half the depth when lying flat (pitch %f)',
    (pitch) => {
      expect(lyingClearance(1.2, pitch)).toBeCloseTo(0.6);
    },
  );

  it('grows with the tilt in between', () => {
    expect(lyingClearance(1.2, Math.PI / 6)).toBeCloseTo(0.3);
  });
});
