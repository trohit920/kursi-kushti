import { describe, expect, it } from 'vitest';
import { JUMP_VELOCITY } from '../../src/core/constants';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import type { FighterAction, FighterState } from '../../src/core/types';
import {
  type AnimationContext,
  type AnimationFrame,
  blendFrames,
  MAX_JOINT_STEP_PER_TICK,
  motionContext,
  motionFrame,
  type PoseKey,
  RESTING_CONTEXT,
  SETTLED_AGE_TICKS,
  sampleKeys,
  stanceOf,
} from '../../src/render/animations';
import type { JointAngles } from '../../src/render/poses';
import { posesOf } from '../../src/render/signaturePoses';
import { fighterOf } from '../core/helpers';
import { animate } from './animate';

const TICKS = 120;
const ROSTER = Object.keys(FIGHTERS);
const MOVEMENT_ACTIONS: readonly FighterAction[] = [
  'idle',
  'walk',
  'jump',
  'hitstun',
  'blockstun',
  'block',
  'guardBroken',
  'ko',
];
const STUN_TICKS = 60;
/** Longest extra recovery the core can add: a full chain bonus plus a guard-break bonus. */
const EXTRA_RECOVERY_TICKS = 27;
/** Smallest swing of the most different joint between two fighters' signature windups, in radians. */
const MIN_WINDUP_SWING = 0.5;
const MIN_LAZY_SLOUCH = 0.3;

/** Builds a fighter of the roster in an action, at a point `tick` ticks into that action. */
function inAction(id: string, action: FighterAction, tick: number): FighterState {
  const base = fighterOf(id, 800, 1);
  if (action === 'walk') return { ...base, action, velocityX: base.facing };
  if (action === 'jump') {
    return { ...base, action, grounded: false, velocityY: JUMP_VELOCITY - tick };
  }
  return { ...base, action, actionTicks: Math.max(0, STUN_TICKS - tick) };
}

/** Builds a fighter a number of frames into a move. */
function attacking(id: string, moveId: string, frame: number): FighterState {
  const attack = {
    moveId,
    frame,
    hasHit: false,
    connected: false,
    brokeGuard: false,
    dirX: 1000,
    dirZ: 0,
  };
  return { ...fighterOf(id, 800, 1), action: 'attack', attack };
}

/** Every move one fighter can start. */
function movesOf(id: string): string[] {
  const def = getFighterDef(id);
  return [
    'punch',
    'kick',
    ...def.combos.map((combo) => combo.finisherMoveId),
    def.specialMoveId,
    def.superMoveId,
  ];
}

/** Frames in the life of a move. */
function moveLength(moveId: string): number {
  const move = getMove(moveId);
  return move.startup + move.active + move.recovery;
}

/** Largest change of any joint between two poses, in radians. */
function largestStep(from: JointAngles, to: JointAngles): number {
  const joints = Object.keys(from) as Array<keyof JointAngles>;
  return Math.max(...joints.map((joint) => Math.abs(from[joint] - to[joint])));
}

/** True when every number of a frame is finite. */
function isFiniteFrame(frame: AnimationFrame): boolean {
  const values = [
    ...Object.values(frame.pose),
    frame.squash,
    frame.capeFlow,
    frame.stackLean,
    frame.cue?.reveal ?? 0,
    frame.cue?.progress ?? 0,
  ];
  return values.every(Number.isFinite);
}

describe('animationFor', () => {
  describe.each(ROSTER)('%s', (id) => {
    it.each(MOVEMENT_ACTIONS)('is finite across 120 ticks of %s', (action) => {
      for (let tick = 0; tick < TICKS; tick++) {
        const context: AnimationContext = { impactAge: tick, koAge: tick, winAge: null };
        expect(isFiniteFrame(animate(inAction(id, action, tick), tick, context))).toBe(true);
      }
    });

    it('holds a settled pose through bonus recovery ticks past the move length', () => {
      for (const moveId of movesOf(id)) {
        const end = moveLength(moveId);
        const settled = animate(attacking(id, moveId, end), end);
        for (let extra = 1; extra <= EXTRA_RECOVERY_TICKS; extra++) {
          const frame = animate(attacking(id, moveId, end + extra), end + extra);
          expect(frame.stackLean).toBeGreaterThanOrEqual(0);
          expect(frame.stackLean).toBe(settled.stackLean);
          expect(frame.cue?.progress ?? 0).toBeLessThanOrEqual(1);
          expect(frame.pose).toEqual(settled.pose);
        }
      }
    });

    it('is finite for every frame of every move across 120 ticks', () => {
      for (const moveId of movesOf(id)) {
        for (let tick = 0; tick < TICKS; tick++) {
          const frame = tick % moveLength(moveId);
          expect(isFiniteFrame(animate(attacking(id, moveId, frame), tick))).toBe(true);
        }
      }
    });

    it.each(MOVEMENT_ACTIONS.filter((action) => action !== 'hitstun'))(
      'moves continuously through %s',
      (action) => {
        let last: AnimationFrame | null = null;
        for (let tick = 0; tick < TICKS; tick++) {
          const context: AnimationContext = { impactAge: null, koAge: tick, winAge: null };
          const current = animate(inAction(id, action, tick), tick, context);
          if (last !== null) {
            expect(largestStep(last.pose, current.pose)).toBeLessThan(MAX_JOINT_STEP_PER_TICK);
          }
          last = current;
        }
      },
    );

    it.each(movesOf(id))('interpolates %s without a jump', (moveId) => {
      let last = stanceOf(id);
      for (let frame = 0; frame < moveLength(moveId); frame++) {
        const current = animate(attacking(id, moveId, frame), frame).pose;
        expect(largestStep(last, current)).toBeLessThan(MAX_JOINT_STEP_PER_TICK);
        last = current;
      }
      expect(largestStep(last, stanceOf(id))).toBeLessThan(MAX_JOINT_STEP_PER_TICK);
    });

    it('rises continuously into its win pose', () => {
      let last = stanceOf(id);
      for (let tick = 0; tick < TICKS; tick++) {
        const context: AnimationContext = { impactAge: null, koAge: null, winAge: tick };
        const current = animate(inAction(id, 'idle', tick), tick, context).pose;
        expect(largestStep(last, current)).toBeLessThan(MAX_JOINT_STEP_PER_TICK);
        last = current;
      }
    });

    it('is deterministic', () => {
      for (let tick = 0; tick < TICKS; tick++) {
        const fighter = attacking(id, getFighterDef(id).superMoveId, tick % 90);
        const context: AnimationContext = { impactAge: tick, koAge: null, winAge: null };
        expect(animate(fighter, tick, context)).toEqual(animate(fighter, tick, context));
      }
    });
  });

  it('gives every fighter its own stance', () => {
    const stances = ROSTER.map((id) => JSON.stringify(stanceOf(id)));
    expect(new Set(stances).size).toBe(ROSTER.length);
  });

  it.each(['specialMoveId', 'superMoveId'] as const)('gives every %s its own windup', (key) => {
    const windups = ROSTER.map((id) => {
      const moveId = getFighterDef(id)[key];
      const frame = getMove(moveId).startup - 1;
      return JSON.stringify(animate(attacking(id, moveId, frame), 0).pose);
    });
    expect(new Set(windups).size).toBe(ROSTER.length);
  });

  it.each(['special', 'super'] as const)(
    'keeps every %s windup at least a clear joint swing from every other',
    (kind) => {
      for (const first of ROSTER) {
        for (const second of ROSTER) {
          if (first >= second) continue;
          const swing = largestStep(posesOf(first)[kind].windup, posesOf(second)[kind].windup);
          expect(swing, `${first} vs ${second}`).toBeGreaterThanOrEqual(MIN_WINDUP_SWING);
        }
      }
    },
  );

  it('slouches the Convenor, lazy even at rest', () => {
    expect(stanceOf('cockroach').spineBend).toBeGreaterThanOrEqual(MIN_LAZY_SLOUCH);
  });

  it('anticipates a punch by pulling back before it swings forward', () => {
    const windup = animate(attacking('cockroach', 'punch', 3), 0).pose;
    const strike = animate(attacking('cockroach', 'punch', getMove('punch').startup), 0).pose;
    expect(windup.rightShoulder).toBeLessThan(stanceOf('cockroach').rightShoulder);
    expect(strike.rightShoulder).toBeGreaterThan(1);
  });

  it('straightens the punching arm out in front during active frames', () => {
    const { pose } = animate(attacking('cockroach', 'punch', getMove('punch').startup), 0);
    expect(pose.rightShoulder).toBeGreaterThan(1);
    expect(pose.rightElbow).toBeLessThan(0.5);
  });

  it('raises the kicking leg in front during active frames', () => {
    const { pose } = animate(attacking('cockroach', 'kick', getMove('kick').startup), 0);
    expect(pose.rightHip).toBeGreaterThan(1);
    expect(pose.rightKnee).toBeLessThan(0.5);
  });

  it('eases back to the stance across recovery', () => {
    const move = getMove('punch');
    const start = move.startup + move.active;
    const early = animate(attacking('cockroach', 'punch', start), 0).pose;
    const late = animate(attacking('cockroach', 'punch', start + move.recovery - 1), 0).pose;
    const stance = stanceOf('cockroach').rightShoulder;
    expect(Math.abs(late.rightShoulder - stance)).toBeLessThan(
      Math.abs(early.rightShoulder - stance),
    );
  });

  it('raises the arms higher in a special windup than in a punch windup', () => {
    const special = getMove('rahool_special');
    const windup = animate(attacking('rahool', 'rahool_special', special.startup - 6), 0);
    const punch = animate(attacking('rahool', 'punch', getMove('punch').startup - 2), 0);
    expect(windup.pose.leftShoulder).toBeGreaterThan(punch.pose.leftShoulder + 0.5);
  });

  it('follows through past the strike before it settles', () => {
    const move = getMove('kick');
    const strike = animate(attacking('rahool', 'kick', move.startup), 0).pose;
    const frames = Array.from({ length: move.recovery }, (_, offset) => {
      const frame = move.startup + move.active + offset;
      return animate(attacking('rahool', 'kick', frame), 0).pose.rightHip;
    });
    expect(Math.max(...frames)).toBeGreaterThan(strike.rightHip);
  });

  it('squashes on the tick of an impact, stretches after it, then settles', () => {
    const fighter = inAction('mody', 'hitstun', 0);
    const at = (impactAge: number): number =>
      animate(fighter, 0, { impactAge, koAge: null, winAge: null }).squash;
    expect(at(0)).toBeLessThan(0.9);
    const rebound = Math.max(...Array.from({ length: 20 }, (_, age) => at(age)));
    expect(rebound).toBeGreaterThan(1.02);
    expect(at(90)).toBeCloseTo(1, 3);
  });

  it('does not squash without an impact', () => {
    expect(animate(inAction('mody', 'idle', 0), 0).squash).toBe(1);
  });

  it('flops a KO over and leaves the body flat and still', () => {
    const fighter = inAction('kejri', 'ko', 0);
    const at = (koAge: number): JointAngles =>
      animate(fighter, koAge, { impactAge: null, koAge, winAge: null }).pose;
    expect(at(0).bodyPitch).toBeGreaterThan(-0.5);
    expect(at(600).bodyPitch).toBeLessThan(-1.4);
    expect(at(600)).toEqual(at(900));
  });

  it('shows a settled KO when no age is given, as on the results screen', () => {
    const settled = animate(inAction('palti', 'ko', 0), 0).pose;
    expect(settled.bodyPitch).toBeLessThan(-1.4);
  });

  it('gives every fighter a different win pose', () => {
    const poses = ROSTER.map((id) =>
      JSON.stringify(
        animate(inAction(id, 'idle', 0), 0, { impactAge: null, koAge: null, winAge: 60 }).pose,
      ),
    );
    expect(new Set(poses).size).toBe(ROSTER.length);
  });

  it.each([
    ['mody', 'mody_special', 'megaphone'],
    ['mody', 'mody_super', 'megaphone'],
    ['cyber', 'cyber_special', 'floatingCharts'],
    ['kejri', 'kejri_super', 'flyingFiles'],
    ['shaw', 'shaw_super', 'whiteboard'],
    ['palti', 'palti_special', 'chair'],
    ['ribbon', 'ribbon_super', 'giantScissors'],
    ['gavel', 'gavel_special', 'gavel'],
    ['camera', 'camera_special', 'bigCamera'],
  ])('brings out the prop of %s in %s', (id, moveId, prop) => {
    const frame = getMove(moveId).startup;
    const { cue } = animate(attacking(id, moveId, frame), 0);
    expect(cue?.prop).toBe(prop);
    expect(cue?.reveal).toBe(1);
  });

  it('has no prop in a plain punch', () => {
    expect(animate(attacking('mody', 'punch', 5), 0).cue).toBeNull();
  });

  it('puts the prop away by the end of the move', () => {
    const moveId = 'mody_special';
    const { cue } = animate(attacking('mody', moveId, moveLength(moveId) - 1), 0);
    expect(cue?.reveal ?? 0).toBeLessThan(0.2);
  });

  it('walks a slow fighter through fewer steps than a quick one', () => {
    const swing = (id: string): number => {
      const walker = inAction(id, 'walk', 0);
      return Math.abs(animate(walker, 5).pose.leftHip);
    };
    expect(swing('gavel')).toBeLessThan(swing('rahool'));
  });
});

describe('reduced motion', () => {
  const running: AnimationContext = { impactAge: 2, koAge: 3, winAge: 4 };

  it('skips impacts and settles KO and win poses at once', () => {
    expect(motionContext(running, true)).toEqual({
      impactAge: null,
      koAge: SETTLED_AGE_TICKS,
      winAge: SETTLED_AGE_TICKS,
    });
  });

  it('does not invent a KO or a win that is not happening', () => {
    expect(motionContext(RESTING_CONTEXT, true)).toEqual(RESTING_CONTEXT);
  });

  it('leaves the context alone when motion is allowed', () => {
    expect(motionContext(running, false)).toBe(running);
  });

  it('removes squash and stretch from every frame, and only when reduced', () => {
    const move = getMove('gavel_special');
    const frame = animate(attacking('gavel', 'gavel_special', move.startup), 0);
    expect(frame.squash).not.toBe(1);
    expect(motionFrame(frame, true).squash).toBe(1);
    expect(motionFrame(frame, true).pose).toEqual(frame.pose);
    expect(motionFrame(frame, false)).toBe(frame);
  });

  it('draws a KO flat from its first tick', () => {
    const fighter = inAction('kejri', 'ko', 0);
    const context = motionContext({ impactAge: null, koAge: 0, winAge: null }, true);
    const { pose } = animate(fighter, 0, context);
    expect(pose.bodyPitch).toBeLessThan(-1.4);
  });
});

describe('sampleKeys', () => {
  const low = { ...stanceOf('mody'), spineBend: 0 };
  const high = { ...low, spineBend: 1 };
  const keys: PoseKey[] = [
    { at: 0, pose: low, squash: 1, ease: 'linear' },
    { at: 10, pose: high, squash: 0.5, ease: 'linear' },
  ];

  it.each([
    [-5, 0],
    [0, 0],
    [5, 0.5],
    [10, 1],
    [50, 1],
  ])('at time %d puts the joint at %d', (time, expected) => {
    expect(sampleKeys(keys, time).pose.spineBend).toBeCloseTo(expected);
  });

  it('interpolates squash along with the joints', () => {
    expect(sampleKeys(keys, 5).squash).toBeCloseTo(0.75);
  });

  it('eases out quickly at the start of a segment', () => {
    const eased: PoseKey[] = [keys[0] as PoseKey, { ...(keys[1] as PoseKey), ease: 'out' }];
    expect(sampleKeys(eased, 5).pose.spineBend).toBeGreaterThan(0.5);
  });
});

describe('blendFrames', () => {
  it('returns the endpoints at 0 and 1', () => {
    const from = animate(inAction('shaw', 'idle', 0), 0);
    const to = animate(attacking('shaw', 'shaw_super', 40), 0);
    expect(blendFrames(from, to, 0).pose).toEqual(from.pose);
    expect(blendFrames(from, to, 1).pose).toEqual(to.pose);
    expect(blendFrames(from, to, 1).cue).toEqual(to.cue);
  });
});
