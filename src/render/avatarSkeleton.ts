/**
 * Fits a fighter's joints to a model from its landmarks, and weights every vertex to the bones that move
 * it. Each vertex follows the bone lines nearest to it, measured from each part's surface, blended
 * smoothly where two parts meet; the head takes everything above the neck except the arms. Pure maths,
 * so the skinning is tested without a renderer.
 */

import type { AvatarLandmarks, LandmarkPoint } from './avatarCatalog';
import type { Bounds } from './avatarGeometry';

/** A point in the model's space. */
export type Vec3 = readonly [number, number, number];

/** The bones of a fighter model, in the order they are skinned; a parent comes before its child. */
export const BONE_NAMES = [
  'pelvis',
  'spine',
  'head',
  'leftShoulder',
  'leftElbow',
  'rightShoulder',
  'rightElbow',
  'leftHip',
  'leftKnee',
  'rightHip',
  'rightKnee',
] as const;

/** One bone's name. */
export type BoneName = (typeof BONE_NAMES)[number];

/** Each bone's parent; the pelvis hangs from the rig. */
export const BONE_PARENT: Readonly<Record<BoneName, BoneName | null>> = {
  pelvis: null,
  spine: 'pelvis',
  head: 'spine',
  leftShoulder: 'spine',
  leftElbow: 'leftShoulder',
  rightShoulder: 'spine',
  rightElbow: 'rightShoulder',
  leftHip: 'pelvis',
  leftKnee: 'leftHip',
  rightHip: 'pelvis',
  rightKnee: 'rightHip',
};

/** Index of a bone in BONE_NAMES. */
export function boneIndex(name: BoneName): number {
  return BONE_NAMES.indexOf(name);
}

/** The joints of one side's arm or leg, from its root to its end. */
export interface ChainPoints {
  root: Vec3;
  bend: Vec3;
  end: Vec3;
}

/** Every joint of a model, in its own space. */
export interface AvatarJoints {
  /** Between the hips, where the pelvis and spine turn. */
  pelvis: Vec3;
  neck: Vec3;
  headTop: Vec3;
  leftArm: ChainPoints;
  rightArm: ChainPoints;
  leftLeg: ChainPoints;
  rightLeg: ChainPoints;
}

/** Finds the middle of the model's depth near a point seen from the front. */
export type DepthAt = (x: number, y: number) => number;

/** How high in the head the top point is taken, as a share of the head's height. */
const HEAD_TOP_SHARE = 0.85;
const HALF = 0.5;
const AXES = 3;

/** One landmark in the model's space, on a side: +1 the fighter's left (+X), -1 its right. */
function placePoint(point: LandmarkPoint, side: 1 | -1, bounds: Bounds, depthAt: DepthAt): Vec3 {
  const halfWidth = ((bounds.max[0] ?? 0) - (bounds.min[0] ?? 0)) * HALF;
  const centreX = ((bounds.max[0] ?? 0) + (bounds.min[0] ?? 0)) * HALF;
  const floor = bounds.min[1] ?? 0;
  const height = (bounds.max[1] ?? 0) - floor;
  const x = centreX + side * point.x * halfWidth;
  const y = floor + point.y * height;
  return [x, y, depthAt(x, y)];
}

/** Places every landmark on the model. */
export function fitJoints(
  landmarks: AvatarLandmarks,
  bounds: Bounds,
  depthAt: DepthAt,
): AvatarJoints {
  const at = (point: LandmarkPoint, side: 1 | -1 = 1): Vec3 =>
    placePoint(point, side, bounds, depthAt);
  const chain = (root: LandmarkPoint, bend: LandmarkPoint, end: LandmarkPoint, side: 1 | -1) => ({
    root: at(root, side),
    bend: at(bend, side),
    end: at(end, side),
  });
  const leftHip = at(landmarks.hip, 1);
  const rightHip = at(landmarks.hip, -1);
  const pelvisY = (leftHip[1] + rightHip[1]) * HALF;
  const pelvisX = (leftHip[0] + rightHip[0]) * HALF;
  const neck = at(landmarks.neck);
  const topY = neck[1] + ((bounds.max[1] ?? 0) - neck[1]) * HEAD_TOP_SHARE;
  return {
    pelvis: [pelvisX, pelvisY, depthAt(pelvisX, pelvisY)],
    neck,
    headTop: [neck[0], topY, depthAt(neck[0], topY)],
    leftArm: chain(landmarks.shoulder, landmarks.elbow, landmarks.wrist, 1),
    rightArm: chain(landmarks.shoulder, landmarks.elbow, landmarks.wrist, -1),
    leftLeg: chain(landmarks.hip, landmarks.knee, landmarks.ankle, 1),
    rightLeg: chain(landmarks.hip, landmarks.knee, landmarks.ankle, -1),
  };
}

/** Distance between two points. */
export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** A bone's line through the body, and how thick the body is about it. */
export interface SkinSegment {
  bone: number;
  from: Vec3;
  to: Vec3;
  radius: number;
}

/** The point on the floor straight below a joint. */
function floorBelow(point: Vec3): Vec3 {
  return [point[0], 0, point[2]];
}

/** The bone lines of the body below the head, with thicknesses from the landmarks. */
export function skinSegments(
  joints: AvatarJoints,
  landmarks: AvatarLandmarks,
  height: number,
): SkinSegment[] {
  const arm = landmarks.armRadius * height;
  const leg = landmarks.legRadius * height;
  const { leftArm, rightArm, leftLeg, rightLeg } = joints;
  const line = (name: BoneName, from: Vec3, to: Vec3, radius: number): SkinSegment => ({
    bone: boneIndex(name),
    from,
    to,
    radius,
  });
  return [
    line('pelvis', leftLeg.root, rightLeg.root, landmarks.pelvisRadius * height),
    line('spine', joints.pelvis, joints.neck, landmarks.torsoRadius * height),
    line('leftShoulder', leftArm.root, leftArm.bend, arm),
    line('leftElbow', leftArm.bend, leftArm.end, arm),
    line('rightShoulder', rightArm.root, rightArm.bend, arm),
    line('rightElbow', rightArm.bend, rightArm.end, arm),
    line('leftHip', leftLeg.root, leftLeg.bend, leg),
    line('leftKnee', leftLeg.bend, floorBelow(leftLeg.end), leg),
    line('rightHip', rightLeg.root, rightLeg.bend, leg),
    line('rightKnee', rightLeg.bend, floorBelow(rightLeg.end), leg),
  ];
}

/** Distance from a point to a line segment. */
export function distanceToSegment(point: Vec3, from: Vec3, to: Vec3): number {
  const along: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const lengthSquared = along[0] ** 2 + along[1] ** 2 + along[2] ** 2;
  const offset: Vec3 = [point[0] - from[0], point[1] - from[1], point[2] - from[2]];
  const projected =
    lengthSquared > 0
      ? (offset[0] * along[0] + offset[1] * along[1] + offset[2] * along[2]) / lengthSquared
      : 0;
  const share = Math.min(1, Math.max(0, projected));
  return distance(point, [
    from[0] + along[0] * share,
    from[1] + along[1] * share,
    from[2] + along[2] * share,
  ]);
}

/** How the head and the blend between parts are weighted. */
export interface SkinBlend {
  /** Height of the neck pivot. */
  neckY: number;
  /** Half the height over which the head fades into the body below. */
  neckBand: number;
  /** Distance over which one part's weight fades into its neighbour's. */
  softness: number;
  /** How the body below the hips follows the legs; without it, the spine holds it as it does the chest. */
  hipCloth?: HipCloth;
}

/**
 * Cloth below the hips, as a kurta or long coat hangs. The torso's thick bone line would otherwise hold
 * it to the spine almost down to the ankles, so a kick swung only the shin and tore a blade out of the
 * hem. Below the hips the spine's weight goes to the pelvis and both legs: evenly at the hips, so a kick
 * lifts the hem like a skirt, and more to the vertex's own side toward the knees.
 */
export interface HipCloth {
  /** Height of the hip joints. */
  hipY: number;
  /** Height of the knees; from here down each side follows its own leg. */
  kneeY: number;
  /** Middle of the hips, and half the distance between the hip joints. */
  centreX: number;
  halfWidth: number;
}

/** Up to four bones per vertex and their weights, as a skinned mesh reads them. */
export interface SkinWeights {
  indices: Uint16Array;
  weights: Float32Array;
}

/** Influences a vertex can have. */
export const INFLUENCES = 4;

const HEAD_BONE = boneIndex('head');
const PELVIS_BONE = boneIndex('pelvis');
const LEFT_THIGH = boneIndex('leftHip');
const RIGHT_THIGH = boneIndex('rightHip');
const SPINE_BONE = boneIndex('spine');
/** Share of the cloth's weight the pelvis keeps at the hips; it falls to none at the knees. */
const PELVIS_AT_HIPS = 0.5;
const ARM_BONES = new Set(
  (['leftShoulder', 'leftElbow', 'rightShoulder', 'rightElbow'] as const).map(boneIndex),
);

/** Smooth step from 0 at -1 to 1 at +1. */
function smoothStep(value: number): number {
  const share = Math.min(1, Math.max(0, (value + 1) * HALF));
  return share * share * (3 - 2 * share);
}

/** Moves the spine's weight of a vertex below the hips onto the pelvis and legs, in place. */
function hangFromHips(weights: number[], point: Vec3, cloth: HipCloth): void {
  if (point[1] >= cloth.hipY) return;
  const spine = weights[SPINE_BONE] ?? 0;
  const towardKnee = smoothStep(((cloth.hipY - point[1]) / (cloth.hipY - cloth.kneeY)) * 2 - 1);
  const side = smoothStep((point[0] - cloth.centreX) / cloth.halfWidth);
  const leftShare = HALF + (side - HALF) * towardKnee;
  const pelvis = PELVIS_AT_HIPS * (1 - towardKnee);
  const legs = spine * (1 - pelvis);
  weights[SPINE_BONE] = 0;
  weights[PELVIS_BONE] = (weights[PELVIS_BONE] ?? 0) + spine * pelvis;
  weights[LEFT_THIGH] = (weights[LEFT_THIGH] ?? 0) + legs * leftShare;
  weights[RIGHT_THIGH] = (weights[RIGHT_THIGH] ?? 0) + legs * (1 - leftShare);
}

/** Weights of one vertex for every bone, before keeping the strongest few. */
export function vertexWeights(
  point: Vec3,
  segments: readonly SkinSegment[],
  blend: SkinBlend,
): number[] {
  const weights = new Array<number>(BONE_NAMES.length).fill(0);
  const reaches = segments.map((s) => distanceToSegment(point, s.from, s.to) - s.radius);
  const nearest = Math.min(...reaches);
  let total = 0;
  let arms = 0;
  segments.forEach((segment, i) => {
    const weight = Math.exp(-((reaches[i] ?? 0) - nearest) / blend.softness);
    weights[segment.bone] = (weights[segment.bone] ?? 0) + weight;
    total += weight;
    if (ARM_BONES.has(segment.bone)) arms += weight;
  });
  const head = smoothStep((point[1] - blend.neckY) / blend.neckBand) * (1 - arms / total);
  for (let bone = 0; bone < weights.length; bone += 1) {
    weights[bone] = ((weights[bone] ?? 0) / total) * (1 - head);
  }
  if (blend.hipCloth !== undefined) hangFromHips(weights, point, blend.hipCloth);
  weights[HEAD_BONE] = head;
  return weights;
}

/** Keeps the strongest influences of a vertex, renormalised to sum to one. */
export function strongest(weights: readonly number[]): { bones: number[]; shares: number[] } {
  const order = weights
    .map((weight, bone) => ({ weight, bone }))
    .sort((first, second) => second.weight - first.weight || first.bone - second.bone)
    .slice(0, INFLUENCES);
  const sum = order.reduce((total, entry) => total + entry.weight, 0) || 1;
  return {
    bones: order.map((entry) => entry.bone),
    shares: order.map((entry) => entry.weight / sum),
  };
}

/** Weights every vertex of a model to its bones. */
export function computeSkinWeights(
  positions: Float32Array,
  segments: readonly SkinSegment[],
  blend: SkinBlend,
): SkinWeights {
  const count = positions.length / AXES;
  const indices = new Uint16Array(count * INFLUENCES);
  const weights = new Float32Array(count * INFLUENCES);
  for (let vertex = 0; vertex < count; vertex += 1) {
    const point: Vec3 = [
      positions[vertex * AXES] ?? 0,
      positions[vertex * AXES + 1] ?? 0,
      positions[vertex * AXES + 2] ?? 0,
    ];
    const { bones, shares } = strongest(vertexWeights(point, segments, blend));
    for (let k = 0; k < INFLUENCES; k += 1) {
      indices[vertex * INFLUENCES + k] = bones[k] ?? 0;
      weights[vertex * INFLUENCES + k] = shares[k] ?? 0;
    }
  }
  return { indices, weights };
}
