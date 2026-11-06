/**
 * Pure mapping from fighter state to joint angles, so animation is testable without Three.js.
 * Each action blends named key poses, and the rig applies the result. Limb angles are positive
 * when the limb swings forward; knees bend backward and elbows bend forward.
 */

import { JUMP_VELOCITY } from '../core/constants';
import type { FighterState, MatchPhase, MoveDef } from '../core/types';

/** One number per joint, in radians. */
export interface JointAngles {
  /** Whole-body tilt about the pelvis; positive leans forward, -PI/2 lies on the back. */
  bodyPitch: number;
  /** Extra turn toward where the fighter faces, on top of its turn to show its face. */
  bodyTurn: number;
  spineBend: number;
  torsoTwist: number;
  headPitch: number;
  headRoll: number;
  leftShoulder: number;
  rightShoulder: number;
  leftArmSpread: number;
  rightArmSpread: number;
  leftElbow: number;
  rightElbow: number;
  leftHip: number;
  rightHip: number;
  leftKnee: number;
  rightKnee: number;
  /** Both legs swung outward from the hips, for a wide stance. */
  legSpread: number;
}

/** Fighting stance shared by all fighters; each one's own stance is built on it. */
export const GUARD: JointAngles = {
  bodyPitch: 0.06,
  bodyTurn: 0,
  spineBend: 0.08,
  torsoTwist: 0,
  headPitch: -0.05,
  headRoll: 0,
  leftShoulder: 0.85,
  rightShoulder: 0.55,
  leftArmSpread: 0.28,
  rightArmSpread: 0.28,
  leftElbow: 1.95,
  rightElbow: 2.1,
  leftHip: 0.42,
  rightHip: -0.12,
  leftKnee: 0.46,
  rightKnee: 0.24,
  legSpread: 0,
};

const PUNCH_WINDUP: JointAngles = {
  ...GUARD,
  bodyPitch: -0.08,
  bodyTurn: 0.25,
  spineBend: -0.14,
  torsoTwist: -0.7,
  leftShoulder: 1.2,
  rightShoulder: -0.75,
  rightElbow: 2.2,
  leftHip: 0.5,
  leftKnee: 0.8,
};

const PUNCH_STRIKE: JointAngles = {
  ...GUARD,
  bodyPitch: 0.26,
  bodyTurn: 0.35,
  spineBend: 0.2,
  torsoTwist: 0.75,
  headPitch: -0.2,
  leftShoulder: -0.25,
  leftElbow: 1.6,
  rightShoulder: 1.62,
  rightArmSpread: 0.05,
  rightElbow: 0.04,
  leftHip: 0.72,
  rightHip: -0.5,
  leftKnee: 0.7,
  rightKnee: 0.1,
};

const KICK_WINDUP: JointAngles = {
  ...GUARD,
  bodyPitch: 0.16,
  bodyTurn: 0.3,
  spineBend: 0.14,
  torsoTwist: 0.3,
  leftHip: 0.18,
  leftKnee: 0.32,
  rightHip: 0.95,
  rightKnee: 1.95,
};

const KICK_STRIKE: JointAngles = {
  ...GUARD,
  bodyPitch: -0.32,
  bodyTurn: 0.45,
  spineBend: -0.14,
  torsoTwist: -0.25,
  headPitch: 0.16,
  leftShoulder: -0.7,
  leftArmSpread: 0.65,
  leftElbow: 0.8,
  rightShoulder: 0.75,
  rightArmSpread: 0.55,
  rightElbow: 1.0,
  leftHip: -0.04,
  leftKnee: 0.22,
  rightHip: 1.72,
  rightKnee: 0.04,
};

const JUMP_RISING: JointAngles = {
  ...GUARD,
  spineBend: 0.06,
  headPitch: -0.2,
  leftShoulder: 2.5,
  rightShoulder: 0.5,
  leftArmSpread: 0.45,
  rightArmSpread: 0.55,
  leftElbow: 0.5,
  rightElbow: 1.1,
  leftHip: 1.3,
  leftKnee: 1.9,
  rightHip: -0.12,
  rightKnee: 0.5,
};

const JUMP_FALLING: JointAngles = {
  ...GUARD,
  spineBend: 0.2,
  headPitch: 0.12,
  leftShoulder: 0.4,
  rightShoulder: -0.2,
  leftArmSpread: 1.25,
  rightArmSpread: 1.25,
  leftElbow: 0.5,
  rightElbow: 0.5,
  leftHip: 0.5,
  leftKnee: 0.5,
  rightHip: 0.1,
  rightKnee: 0.65,
};

const HIT_RECOIL: JointAngles = {
  ...GUARD,
  bodyPitch: -0.3,
  bodyTurn: 0.2,
  spineBend: -0.42,
  torsoTwist: 0.4,
  headPitch: 0.5,
  headRoll: 0.28,
  leftShoulder: -0.4,
  rightShoulder: -0.6,
  leftArmSpread: 1.1,
  rightArmSpread: 1.2,
  leftElbow: 0.6,
  rightElbow: 0.5,
  leftHip: 0.55,
  rightHip: -0.35,
  leftKnee: 0.5,
  rightKnee: 0.15,
};

const BLOCK: JointAngles = {
  ...GUARD,
  bodyPitch: 0.16,
  spineBend: 0.22,
  headPitch: 0.26,
  leftShoulder: 1.15,
  rightShoulder: 1.15,
  leftArmSpread: 0.04,
  rightArmSpread: 0.04,
  leftElbow: 2.35,
  rightElbow: 2.35,
  leftHip: 0.5,
  rightHip: -0.25,
  leftKnee: 0.85,
  rightKnee: 0.5,
};

const BLOCK_IMPACT: JointAngles = {
  ...BLOCK,
  bodyPitch: -0.04,
  spineBend: 0.05,
  headPitch: 0.4,
  headRoll: 0.12,
  leftShoulder: 1.4,
  rightShoulder: 1.4,
  leftElbow: 2.1,
  rightElbow: 2.1,
  leftHip: 0.62,
  leftKnee: 1.0,
};

/** Every joint's name, worked out once, as blending runs several times a frame. */
const JOINT_NAMES = Object.keys(GUARD) as ReadonlyArray<keyof JointAngles>;

const GUARD_BROKEN: JointAngles = {
  ...GUARD,
  bodyPitch: 0.3,
  spineBend: 0.55,
  headPitch: 0.45,
  headRoll: 0.3,
  leftShoulder: 0.1,
  rightShoulder: 0.1,
  leftArmSpread: 0.2,
  rightArmSpread: 0.2,
  leftElbow: 0.25,
  rightElbow: 0.25,
  leftHip: 0.65,
  rightHip: 0.2,
  leftKnee: 1.05,
  rightKnee: 0.8,
};

const KO_FLAT: JointAngles = {
  ...GUARD,
  bodyPitch: -Math.PI / 2,
  bodyTurn: 0.6,
  spineBend: 0,
  headPitch: -0.2,
  headRoll: 0.35,
  leftShoulder: 0.35,
  rightShoulder: 0.1,
  leftArmSpread: 1.35,
  rightArmSpread: 1.15,
  leftElbow: 0.5,
  rightElbow: 0.35,
  leftHip: 0.3,
  rightHip: 0.05,
  leftKnee: 0.65,
  rightKnee: 0.15,
};

/** Walk phase gained per tick, in radians, matched to walk speed so the feet do not skate. */
const WALK_PHASE_PER_TICK = 0.23;
const WALK_LEG_SWING = 0.8;
const WALK_KNEE_BASE = 0.2;
const WALK_KNEE_LIFT = 1;
const WALK_ARM_SWING = 0.7;
const WALK_BOB = 0.07;
const WALK_LEAN = 0.1;
const BREATH_PHASE_PER_TICK = 0.075;
const BREATH_SPINE = 0.035;
const BREATH_KNEE = 0.05;
const BREATH_ARM = 0.05;
const STUN_SHAKE_PHASE_PER_TICK = 1.9;
const STUN_SHAKE_HEAD = 0.05;
const DIZZY_PHASE_PER_TICK = 0.09;
const DIZZY_SWAY = 0.14;
const HIT_RECOIL_FULL_TICKS = 8;
const WALK_BOB_DOUBLING = 2;

/** Blends every joint linearly from one pose to another. */
export function blendPose(from: JointAngles, to: JointAngles, amount: number): JointAngles {
  const blended = { ...from };
  for (let i = 0; i < JOINT_NAMES.length; i++) {
    const joint = JOINT_NAMES[i] as keyof JointAngles;
    blended[joint] = from[joint] * (1 - amount) + to[joint] * amount;
  }
  return blended;
}

/** Guard stance with a slow breathing motion. */
function idlePose(tick: number): JointAngles {
  const breath = Math.sin(tick * BREATH_PHASE_PER_TICK);
  return {
    ...GUARD,
    spineBend: GUARD.spineBend + breath * BREATH_SPINE,
    leftKnee: GUARD.leftKnee + breath * BREATH_KNEE,
    rightKnee: GUARD.rightKnee + breath * BREATH_KNEE,
    leftShoulder: GUARD.leftShoulder + breath * BREATH_ARM,
    rightShoulder: GUARD.rightShoulder - breath * BREATH_ARM,
  };
}

/** Walk cycle; walking away from the opponent runs the cycle in reverse. */
function walkPose(fighter: FighterState, tick: number): JointAngles {
  const direction = fighter.velocityX * fighter.facing >= 0 ? 1 : -1;
  const phase = tick * WALK_PHASE_PER_TICK;
  const swing = Math.sin(phase) * direction;
  const lift = Math.cos(phase);
  const bob = Math.sin(phase * WALK_BOB_DOUBLING) * WALK_BOB;
  return {
    ...GUARD,
    bodyPitch: WALK_LEAN * direction,
    spineBend: GUARD.spineBend + bob,
    headRoll: swing * WALK_BOB,
    torsoTwist: swing * WALK_LEAN,
    leftShoulder: GUARD.leftShoulder - swing * WALK_ARM_SWING,
    rightShoulder: GUARD.rightShoulder + swing * WALK_ARM_SWING,
    leftHip: swing * WALK_LEG_SWING,
    rightHip: -swing * WALK_LEG_SWING,
    leftKnee: WALK_KNEE_BASE + Math.max(0, lift) * WALK_KNEE_LIFT,
    rightKnee: WALK_KNEE_BASE + Math.max(0, -lift) * WALK_KNEE_LIFT,
  };
}

/** Tuck on the way up, spread limbs on the way down. */
function jumpPose(fighter: FighterState): JointAngles {
  const falling = (JUMP_VELOCITY - fighter.velocityY) / (2 * JUMP_VELOCITY);
  return blendPose(JUMP_RISING, JUMP_FALLING, Math.min(1, Math.max(0, falling)));
}

/** Key poses of a plain attack; animations.ts adds the timing and each fighter's signature moves. */
export function keyPosesFor(move: MoveDef): { windup: JointAngles; strike: JointAngles } {
  return move.id === 'kick'
    ? { windup: KICK_WINDUP, strike: KICK_STRIKE }
    : { windup: PUNCH_WINDUP, strike: PUNCH_STRIKE };
}

/** Recoil scaled by the stun left, with a fast head shake. */
function hitPose(fighter: FighterState, tick: number): JointAngles {
  const strength = Math.min(1, fighter.actionTicks / HIT_RECOIL_FULL_TICKS);
  const pose = blendPose(GUARD, HIT_RECOIL, strength);
  const shake = Math.sin(tick * STUN_SHAKE_PHASE_PER_TICK) * STUN_SHAKE_HEAD * strength;
  return { ...pose, headRoll: pose.headRoll + shake };
}

/** Slumped stance swaying from side to side. */
function guardBrokenPose(tick: number): JointAngles {
  const sway = Math.sin(tick * DIZZY_PHASE_PER_TICK) * DIZZY_SWAY;
  return { ...GUARD_BROKEN, headRoll: GUARD_BROKEN.headRoll + sway, torsoTwist: sway };
}

/** Joint angles of a fighter at a tick, the same for the same inputs; attacks are keyed in animations.ts. */
export function poseFor(fighter: FighterState, tick: number): JointAngles {
  switch (fighter.action) {
    case 'idle':
      return idlePose(tick);
    case 'walk':
      return walkPose(fighter, tick);
    case 'jump':
      return jumpPose(fighter);
    case 'attack':
      return GUARD;
    case 'hitstun':
      return hitPose(fighter, tick);
    case 'block':
      return BLOCK;
    case 'blockstun':
      return BLOCK_IMPACT;
    case 'guardBroken':
      return guardBrokenPose(tick);
    case 'ko':
      return KO_FLAT;
  }
}

/** What to draw for a fighter: outside the fight the core freezes attacks, so show them at rest. */
export function fighterAtRest(fighter: FighterState, phase: MatchPhase): FighterState {
  if (phase === 'fight' || fighter.action === 'ko' || !fighter.grounded) return fighter;
  return { ...fighter, action: 'idle' };
}

/** Height of the pelvis that keeps the lowest foot on the floor, never below the clearance. */
export function pelvisHeight(
  pose: JointAngles,
  thighLength: number,
  shinLength: number,
  clearance: number,
): number {
  const footDrop = (hip: number, knee: number): number => {
    const thighAngle = hip - pose.bodyPitch;
    const reach = thighLength * Math.cos(thighAngle) + shinLength * Math.cos(thighAngle - knee);
    return reach * Math.cos(pose.legSpread);
  };
  return Math.max(
    footDrop(pose.leftHip, pose.leftKnee),
    footDrop(pose.rightHip, pose.rightKnee),
    clearance,
  );
}
