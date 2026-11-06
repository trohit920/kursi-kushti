/**
 * Keyed animation on top of poseFor: tracks of key poses with easing, anticipation, follow-through,
 * squash and stretch, signature windups, a KO flop and win poses. Everything here is a pure function
 * of plain data, so the same fighter, tick and context always draw the same frame.
 */

import { WALK_SPEED } from '../core/constants';
import { getMove } from '../core/data/moves';
import type { ActiveAttack, FighterDef, FighterState, MoveDef, MoveProp } from '../core/types';
import { blendPose, GUARD, type JointAngles, keyPosesFor, poseFor } from './poses';
import { posesOf } from './signaturePoses';

/** Largest change of any joint between two ticks outside a hit reaction, in radians. */
export const MAX_JOINT_STEP_PER_TICK = 1.3;

/** How a segment of a track speeds up or slows down. */
export type KeyEase = 'linear' | 'out' | 'inOut';

/** One key of a track: at this time, the body is in this pose. */
export interface PoseKey {
  /** Time of the key, in ticks from the start of the track. */
  at: number;
  pose: JointAngles;
  /** Height scale about the feet: below 1 squashes, above 1 stretches. */
  squash: number;
  /** Ease of the segment that ends at this key. */
  ease: KeyEase;
}

/** A prop brought out by the move in progress. */
export interface PropCue {
  prop: MoveProp;
  /** Size of the prop, 0 hidden to 1 full. */
  reveal: number;
  /** How far through the move the fighter is, 0 to 1. */
  progress: number;
}

/** Everything the rig needs to draw a fighter on one frame. */
export interface AnimationFrame {
  pose: JointAngles;
  /** Height scale about the feet: below 1 squashes, above 1 stretches. */
  squash: number;
  /** How hard a cape streams out, 0 hanging to 1 flying. */
  capeFlow: number;
  /** Lean of a carried stack, in radians; positive tips it forward. */
  stackLean: number;
  cue: PropCue | null;
}

/** What the fighter's state alone cannot say; each age is in ticks, null when it does not apply. */
export interface AnimationContext {
  /** Ticks since a hit last landed on this fighter. */
  impactAge: number | null;
  /** Ticks since this fighter went down. */
  koAge: number | null;
  /** Ticks since this fighter won the round. */
  winAge: number | null;
}

/** Context of a fighter with nothing special going on. */
export const RESTING_CONTEXT: AnimationContext = { impactAge: null, koAge: null, winAge: null };

/** An age at which every timed pose has finished: risen, or down, and still, in ticks. */
export const SETTLED_AGE_TICKS = 120;

/** Share of the startup spent pulling back; the rest swings through. */
const WINDUP_SHARE = 0.6;
/** Share of a special's or super's startup at which the windup is held until the release. */
const SIGNATURE_HOLD_SHARE = 0.82;
const SIGNATURE_WINDUP_SHARE = 0.5;
/** Share of the recovery spent carrying through past the strike. */
const FOLLOW_SHARE = 0.3;
/** How far past the strike the follow-through carries, as a share of the swing from guard. */
const FOLLOW_OVERSHOOT = 0.12;
/** How much harder a finisher swings than a plain punch. */
const FINISHER_EXAGGERATION = 1.22;
const WINDUP_SQUASH = 0.95;
const SIGNATURE_WINDUP_SQUASH = 0.9;
const STRIKE_STRETCH = 1.05;
const SIGNATURE_STRIKE_STRETCH = 1.12;
const FOLLOW_SQUASH = 0.97;

/** Depth of the squash on the tick a hit lands. */
const IMPACT_SQUASH = 0.26;
const IMPACT_DECAY_TICKS = 7;
const IMPACT_RADIANS_PER_TICK = 0.45;

const PROP_REVEAL_TICKS = 10;
const PROP_HIDE_TICKS = 10;

const WIN_RISE_TICKS = 16;
const WIN_BOB_PHASE_PER_TICK = 0.14;
const WIN_BOB_SPINE = 0.05;
const WIN_BOB_KNEE = 0.07;
const WIN_SQUASH = 0.04;

const KO_REEL_TICKS = 9;
const KO_FALL_TICKS = 22;
const KO_BOUNCE_TICKS = 30;
const KO_SETTLE_TICKS = 42;
const KO_TWITCH_TICKS = 58;
const KO_SETTLED_TICKS = 72;
const KO_FLOOR_SQUASH = 0.78;
const KO_REEL_STRETCH = 1.1;
const KO_BOUNCE_STRETCH = 1.05;
const KO_SLAM_TICKS = 2;
const KO_TWITCH_KNEE = 0.5;
const KO_TWITCH_HIP = 0.35;
/** Stack lean of a fighter who is down: the tower stays up on the fallen body, in radians. */
const KO_STACK_LEAN = 1.42;
const KO_REEL_JOINTS: Partial<JointAngles> = {
  bodyPitch: -0.3,
  spineBend: -0.3,
  headPitch: 0.45,
  leftShoulder: 1.7,
  rightShoulder: 2.1,
  leftArmSpread: 1.05,
  rightArmSpread: 1.15,
  leftElbow: 0.3,
  rightElbow: 0.3,
  legSpread: 0,
  leftHip: 0.15,
  rightHip: -0.1,
  leftKnee: 0.12,
  rightKnee: 0.05,
};
const KO_FALL_JOINTS: Partial<JointAngles> = {
  bodyPitch: -1.25,
  spineBend: 0.1,
  leftHip: 0.5,
  leftKnee: 0.5,
};
const KO_BOUNCE_JOINTS: Partial<JointAngles> = {
  bodyPitch: -1.34,
  spineBend: 0.3,
  leftHip: 0.9,
  rightHip: 0.7,
  leftKnee: 0.5,
  rightKnee: 0.3,
  leftShoulder: 1.1,
  rightShoulder: 0.9,
};

const IDLE_FLOW = 0.26;
const WALK_FLOW = 0.55;
const AIR_FLOW = 0.8;
const HURT_FLOW = 0.7;
const ATTACK_FLOW = 0.5;
const SIGNATURE_FLOW = 1;
const KO_FLOW = 0;
const WIN_FLOW = 0.45;

const STACK_SWAY_PHASE_PER_TICK = 0.05;
const STACK_IDLE_SWAY = 0.025;
const STACK_WALK_SWAY = 0.09;
const STACK_WALK_PHASE_PER_TICK = 0.23;
const STACK_HURT_LEAN = -0.26;
const STACK_ATTACK_LEAN = 0.16;
const STACK_SUPER_LEAN = 0.5;

/** Moves a value from 0 to 1 along an ease. */
function easeAmount(amount: number, ease: KeyEase): number {
  if (ease === 'out') return 1 - (1 - amount) ** 2;
  if (ease === 'inOut') return amount * amount * (3 - 2 * amount);
  return amount;
}

/** Reads a track at a time, holding the first and last keys beyond its ends. */
export function sampleKeys(
  keys: readonly PoseKey[],
  time: number,
): {
  pose: JointAngles;
  squash: number;
} {
  const first = keys[0];
  if (first === undefined || time <= first.at) {
    return { pose: first?.pose ?? GUARD, squash: first?.squash ?? 1 };
  }
  let previous = first;
  for (const key of keys) {
    if (time <= key.at) {
      const span = key.at - previous.at;
      const amount = span <= 0 ? 1 : easeAmount((time - previous.at) / span, key.ease);
      return {
        pose: blendPose(previous.pose, key.pose, amount),
        squash: previous.squash + (key.squash - previous.squash) * amount,
      };
    }
    previous = key;
  }
  return { pose: previous.pose, squash: previous.squash };
}

/** Moves a pose further from a base by a factor: 1 is unchanged and above 1 exaggerates. */
function exaggerate(base: JointAngles, pose: JointAngles, factor: number): JointAngles {
  return blendPose(base, pose, factor);
}

/** The roster fighter whose pose set a fighter uses: its own, or the style a custom fighter borrows. */
export function poseSetOf(def: FighterDef): string {
  return def.styleId ?? def.id;
}

/** The stance a fighter returns to between moves. */
export function stanceOf(poseSet: string): JointAngles {
  return posesOf(poseSet).stance;
}

/** Windup and strike of a move for a fighter: signature for a special or super. */
function attackPoses(poseSet: string, move: MoveDef): { windup: JointAngles; strike: JointAngles } {
  const poses = posesOf(poseSet);
  if (move.kind === 'special') return poses.special;
  if (move.kind === 'super') return poses.super;
  const keys = keyPosesFor(move);
  if (move.kind === 'light' || move.id === 'kick') return keys;
  return {
    windup: exaggerate(GUARD, keys.windup, FINISHER_EXAGGERATION),
    strike: exaggerate(GUARD, keys.strike, FINISHER_EXAGGERATION),
  };
}

/** Keys of a plain move or finisher: a quick pull back, then the swing through. */
function plainWindupKeys(move: MoveDef, windup: JointAngles): PoseKey[] {
  return [{ at: move.startup * WINDUP_SHARE, pose: windup, squash: WINDUP_SQUASH, ease: 'linear' }];
}

/** Keys of a signature windup: rise into it, then hold it under a charge until the release. */
function signatureWindupKeys(move: MoveDef, windup: JointAngles): PoseKey[] {
  return [
    {
      at: move.startup * SIGNATURE_WINDUP_SHARE,
      pose: windup,
      squash: SIGNATURE_WINDUP_SQUASH,
      ease: 'inOut',
    },
    {
      at: move.startup * SIGNATURE_HOLD_SHARE,
      pose: windup,
      squash: SIGNATURE_WINDUP_SQUASH,
      ease: 'linear',
    },
  ];
}

/** Builds the whole track of a move: stance, windup, strike, follow-through and back. */
function buildAttackTrack(poseSet: string, move: MoveDef): PoseKey[] {
  const stance = stanceOf(poseSet);
  const { windup, strike } = attackPoses(poseSet, move);
  const isSignature = move.kind === 'special' || move.kind === 'super';
  const stretch = isSignature ? SIGNATURE_STRIKE_STRETCH : STRIKE_STRETCH;
  const recoveryStart = move.startup + move.active;
  const overshoot = exaggerate(windup, strike, 1 + FOLLOW_OVERSHOOT);
  return [
    { at: 0, pose: stance, squash: 1, ease: 'linear' },
    ...(isSignature ? signatureWindupKeys(move, windup) : plainWindupKeys(move, windup)),
    { at: move.startup, pose: strike, squash: stretch, ease: 'linear' },
    { at: recoveryStart - 1, pose: strike, squash: stretch, ease: 'linear' },
    {
      at: recoveryStart + move.recovery * FOLLOW_SHARE,
      pose: overshoot,
      squash: FOLLOW_SQUASH,
      ease: 'out',
    },
    { at: recoveryStart + move.recovery, pose: stance, squash: 1, ease: 'inOut' },
  ];
}

const attackTracks = new Map<string, readonly PoseKey[]>();

/** Returns the track of a move for a fighter, built once. */
function attackTrack(poseSet: string, move: MoveDef): readonly PoseKey[] {
  const key = `${poseSet}:${move.id}`;
  const known = attackTracks.get(key);
  if (known !== undefined) return known;
  const built = buildAttackTrack(poseSet, move);
  attackTracks.set(key, built);
  return built;
}

/** Adds what one pose does differently from the guard to another pose. */
function withStance(base: JointAngles, stance: JointAngles): JointAngles {
  const result = { ...base };
  for (const joint of Object.keys(base) as Array<keyof JointAngles>) {
    result[joint] = base[joint] + stance[joint] - GUARD[joint];
  }
  return result;
}

/** Height scale of a body some ticks after an impact: a squash that rebounds and dies away. */
function impactSquash(age: number): number {
  return (
    1 -
    IMPACT_SQUASH * Math.exp(-age / IMPACT_DECAY_TICKS) * Math.cos(age * IMPACT_RADIANS_PER_TICK)
  );
}

/** Keys of a KO: stiff reel back, topple, floor slam, bounce, settle and one last twitch. */
function buildKoTrack(fighter: FighterState, poseSet: string): PoseKey[] {
  const flat = poseFor(fighter, 0);
  const stance = stanceOf(poseSet);
  const reel: JointAngles = { ...stance, ...KO_REEL_JOINTS };
  const falling: JointAngles = { ...reel, ...KO_FALL_JOINTS };
  const bounce: JointAngles = { ...flat, ...KO_BOUNCE_JOINTS };
  const twitch: JointAngles = {
    ...flat,
    rightKnee: flat.rightKnee + KO_TWITCH_KNEE,
    rightHip: flat.rightHip + KO_TWITCH_HIP,
  };
  return [
    { at: 0, pose: stance, squash: 1, ease: 'linear' },
    { at: KO_REEL_TICKS, pose: reel, squash: KO_REEL_STRETCH, ease: 'out' },
    { at: KO_FALL_TICKS, pose: falling, squash: 1, ease: 'inOut' },
    { at: KO_FALL_TICKS + KO_SLAM_TICKS, pose: flat, squash: KO_FLOOR_SQUASH, ease: 'linear' },
    { at: KO_BOUNCE_TICKS, pose: bounce, squash: KO_BOUNCE_STRETCH, ease: 'out' },
    { at: KO_SETTLE_TICKS, pose: flat, squash: 1, ease: 'inOut' },
    { at: KO_TWITCH_TICKS, pose: twitch, squash: 1, ease: 'inOut' },
    { at: KO_SETTLED_TICKS, pose: flat, squash: 1, ease: 'inOut' },
  ];
}

const koTracks = new Map<string, readonly PoseKey[]>();

/** Returns the KO track of a fighter, built once. */
function koTrack(fighter: FighterState, poseSet: string): readonly PoseKey[] {
  const known = koTracks.get(poseSet);
  if (known !== undefined) return known;
  const built = buildKoTrack(fighter, poseSet);
  koTracks.set(poseSet, built);
  return built;
}

/** Age on the KO track that shows a fighter getting up: the flop played backward over the rise. */
export function riseKoAge(riseTicksLeft: number, riseTicks: number): number {
  return (KO_FALL_TICKS * Math.max(0, riseTicksLeft)) / riseTicks;
}

/** Draws a fighter who is down: the flop while the age runs, flat and still after it. */
function koFrame(
  fighter: FighterState,
  def: FighterDef,
  context: AnimationContext,
): AnimationFrame {
  const age = context.koAge ?? KO_SETTLED_TICKS;
  const { pose, squash } = sampleKeys(koTrack(fighter, poseSetOf(def)), age);
  const stackLean = KO_STACK_LEAN * Math.min(1, age / KO_FALL_TICKS);
  return { pose, squash, capeFlow: KO_FLOW, stackLean, cue: null };
}

/** Prop of a move for a fighter, from its plain-data look. */
function movePropOf(def: FighterDef, move: MoveDef): MoveProp | null {
  const { visual } = def;
  if (move.kind === 'special') return visual.specialProp;
  if (move.kind === 'super') return visual.superProp;
  return null;
}

/** The prop cue of a move in progress: it pops out early and goes away at the end. */
function attackCue(def: FighterDef, attack: ActiveAttack, move: MoveDef): PropCue | null {
  const prop = movePropOf(def, move);
  if (prop === null) return null;
  const total = move.startup + move.active + move.recovery;
  const rising = (attack.frame + 1) / PROP_REVEAL_TICKS;
  const falling = (total - 1 - attack.frame) / PROP_HIDE_TICKS;
  const reveal = Math.max(0, Math.min(1, rising, falling));
  return { prop, reveal: easeAmount(reveal, 'out'), progress: Math.min(1, attack.frame / total) };
}

/** Lean of a carried stack during a move: it lags behind, then tips over with the strike. */
function attackLean(attack: ActiveAttack, move: MoveDef): number {
  if (attack.frame < move.startup) return -(attack.frame / move.startup) * STACK_ATTACK_LEAN;
  const limit = move.kind === 'super' ? STACK_SUPER_LEAN : STACK_ATTACK_LEAN;
  const recoveryLeft = Math.max(0, move.startup + move.active + move.recovery - attack.frame);
  return limit * Math.min(1, recoveryLeft / move.recovery);
}

/** Draws a fighter partway through a move. */
function attackFrame(fighter: FighterState, def: FighterDef): AnimationFrame {
  const attack = fighter.attack;
  const poseSet = poseSetOf(def);
  if (attack === null) return plainFrame(stanceOf(poseSet), IDLE_FLOW, 0);
  const move = getMove(attack.moveId);
  const { pose, squash } = sampleKeys(attackTrack(poseSet, move), attack.frame);
  const isSignature = move.kind === 'special' || move.kind === 'super';
  return {
    pose,
    squash,
    capeFlow: isSignature ? SIGNATURE_FLOW : ATTACK_FLOW,
    stackLean: attackLean(attack, move),
    cue: attackCue(def, attack, move),
  };
}

/** Builds a frame with no squash and no prop. */
function plainFrame(pose: JointAngles, capeFlow: number, stackLean: number): AnimationFrame {
  return { pose, squash: 1, capeFlow, stackLean, cue: null };
}

/** Draws a winner: rises into the win pose, shows off the super's prop, and bobs happily. */
function winFrame(def: FighterDef, age: number): AnimationFrame {
  const poseSet = poseSetOf(def);
  const { win } = posesOf(poseSet);
  const rise = easeAmount(Math.min(1, age / WIN_RISE_TICKS), 'inOut');
  const bob = Math.sin(age * WIN_BOB_PHASE_PER_TICK) * rise;
  const pose = blendPose(stanceOf(poseSet), win, rise);
  const prop = def.visual.superProp;
  return {
    pose: {
      ...pose,
      spineBend: pose.spineBend + bob * WIN_BOB_SPINE,
      leftKnee: pose.leftKnee + Math.abs(bob) * WIN_BOB_KNEE,
      rightKnee: pose.rightKnee + Math.abs(bob) * WIN_BOB_KNEE,
    },
    squash: 1 + bob * WIN_SQUASH,
    capeFlow: WIN_FLOW,
    stackLean: bob * STACK_IDLE_SWAY,
    cue:
      prop === null ? null : { prop, reveal: rise, progress: Math.min(1, age / KO_SETTLED_TICKS) },
  };
}

/** Draws a fighter in movement or in a stun, on top of the shared poses. */
function movementFrame(fighter: FighterState, def: FighterDef, tick: number): AnimationFrame {
  const idleSway = Math.sin(tick * STACK_SWAY_PHASE_PER_TICK) * STACK_IDLE_SWAY;
  const stance = stanceOf(poseSetOf(def));
  switch (fighter.action) {
    case 'idle':
      return plainFrame(withStance(poseFor(fighter, tick), stance), IDLE_FLOW, idleSway);
    case 'walk': {
      const stride = tick * (def.walkSpeed / WALK_SPEED);
      const sway = Math.sin(stride * STACK_WALK_PHASE_PER_TICK) * STACK_WALK_SWAY;
      return plainFrame(withStance(poseFor(fighter, stride), stance), WALK_FLOW, sway);
    }
    case 'jump':
      return plainFrame(poseFor(fighter, tick), AIR_FLOW, idleSway);
    case 'hitstun':
    case 'guardBroken':
      return plainFrame(poseFor(fighter, tick), HURT_FLOW, STACK_HURT_LEAN);
    default:
      return plainFrame(poseFor(fighter, tick), IDLE_FLOW, idleSway);
  }
}

/** Blends two frames, for tick interpolation and smoothing; the prop cue comes from the later one. */
export function blendFrames(
  from: AnimationFrame,
  to: AnimationFrame,
  amount: number,
): AnimationFrame {
  return {
    pose: blendPose(from.pose, to.pose, amount),
    squash: from.squash + (to.squash - from.squash) * amount,
    capeFlow: from.capeFlow + (to.capeFlow - from.capeFlow) * amount,
    stackLean: from.stackLean + (to.stackLean - from.stackLean) * amount,
    cue: to.cue,
  };
}

/** The context a view should animate with: reduced motion skips impacts and jumps to settled poses. */
export function motionContext(ages: AnimationContext, reduced: boolean): AnimationContext {
  if (!reduced) return ages;
  return {
    impactAge: null,
    koAge: ages.koAge === null ? null : SETTLED_AGE_TICKS,
    winAge: ages.winAge === null ? null : SETTLED_AGE_TICKS,
  };
}

/** The frame a view should draw: reduced motion keeps the body's shape, with no squash or stretch. */
export function motionFrame(frame: AnimationFrame, reduced: boolean): AnimationFrame {
  return reduced ? { ...frame, squash: 1 } : frame;
}

/** Returns the frame of a fighter at a tick; the same inputs always give the same frame. */
export function animationFor(
  fighter: FighterState,
  def: FighterDef,
  tick: number,
  context: AnimationContext = RESTING_CONTEXT,
): AnimationFrame {
  if (fighter.action === 'ko') return koFrame(fighter, def, context);
  if (context.winAge !== null) return winFrame(def, context.winAge);
  const frame =
    fighter.action === 'attack' ? attackFrame(fighter, def) : movementFrame(fighter, def, tick);
  if (context.impactAge === null) return frame;
  return { ...frame, squash: frame.squash * impactSquash(context.impactAge) };
}
