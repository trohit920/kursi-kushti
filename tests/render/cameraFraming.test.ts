import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARENA_DEPTH, ARENA_WIDTH, JUMP_VELOCITY, SUPER_MAX } from '../../src/core/constants';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT, type Telegraph } from '../../src/core/types';
import {
  CAMERA_RATE,
  CAMERA_REDUCED_RATE,
  CAMERA_REDUCED_ZONE_MAX_STEP,
  CAMERA_ZONE_MAX_STEP,
  followPose,
  holdInFrame,
  stepCamera,
} from '../../src/render/cameraFollow';
import {
  CAMERA_MAX_BACK,
  CAMERA_MAX_YAW,
  CAMERA_MIN_BACK,
  CAMERA_TILT_DEGREES,
  type CameraPose,
  FIGHTER_TOP,
  FrameSubjects,
  frameCamera,
  projectPoint,
  type SafeFrame,
  safeFrameFor,
  viewRay,
  zoneOnFloor,
} from '../../src/render/cameraFraming';
import { SCREEN_KEY_CSS } from '../../src/render/controlSizes';
import { smoothingFactor, worldToSceneX, worldToSceneZ } from '../../src/render/viewMath';

const STYLES = readFileSync('src/ui/styles.css', 'utf8');
const ASPECTS: readonly number[] = [0.46, 1, 4 / 3, 16 / 9, 844 / 390, 2.33, 3];
const SAFE: SafeFrame = { top: 0.16, bottom: 0.03, left: 0.05, right: 0.05 };
const GRID_X: readonly number[] = [0, 400, 800, 1200, ARENA_WIDTH];
const GRID_Z: readonly number[] = [0, 225, 450, 675, ARENA_DEPTH];
/** Highest a fighter's feet get on a full jump, in scene units. */
const JUMP_PEAK = (JUMP_VELOCITY * (JUMP_VELOCITY + 1)) / 2 / 100;
const EPSILON = 1e-6;

type Spot = readonly [number, number];

/** Every pair of grid positions on the floor, in world units. */
function allPairs(): Array<readonly [Spot, Spot]> {
  const spots = GRID_X.flatMap((x) => GRID_Z.map((z): Spot => [x, z]));
  return spots.flatMap((first) => spots.map((second) => [first, second] as const));
}

const PAIRS = allPairs();

/** The subjects of two fighters given in world units. */
function subjectsOf(first: Spot, second: Spot): FrameSubjects {
  const subjects = new FrameSubjects();
  subjects.addFighter(worldToSceneX(first[0]), worldToSceneZ(first[1]));
  subjects.addFighter(worldToSceneX(second[0]), worldToSceneZ(second[1]));
  return subjects;
}

/** True when a scene point lands inside the safe part of the screen. */
function inSafeFrame(
  pose: CameraPose,
  point: readonly [number, number, number],
  aspect: number,
): boolean {
  const seen = projectPoint(pose, point[0], point[1], point[2], aspect);
  return (
    seen.depth > 0 &&
    seen.x >= -1 + 2 * SAFE.left - EPSILON &&
    seen.x <= 1 - 2 * SAFE.right + EPSILON &&
    seen.y >= -1 + 2 * SAFE.bottom - EPSILON &&
    seen.y <= 1 - 2 * SAFE.top + EPSILON
  );
}

/** Asserts the feet and the head at a jump's peak of a fighter are inside the safe frame. */
function expectFramed(pose: CameraPose, spot: Spot, aspect: number): void {
  const x = worldToSceneX(spot[0]);
  const z = worldToSceneZ(spot[1]);
  expect(inSafeFrame(pose, [x, 0, z], aspect)).toBe(true);
  expect(inSafeFrame(pose, [x, FIGHTER_TOP + JUMP_PEAK, z], aspect)).toBe(true);
}

describe('frameCamera', () => {
  it.each(ASPECTS)('frames both fighters at every position pair, aspect %f', (aspect) => {
    for (const [first, second] of PAIRS) {
      const pose = frameCamera(subjectsOf(first, second), aspect, SAFE);
      expectFramed(pose, first, aspect);
      expectFramed(pose, second, aspect);
    }
  });

  it.each(ASPECTS)('keeps the zoom inside its limits at aspect %f', (aspect) => {
    for (const [first, second] of PAIRS) {
      const { back } = frameCamera(subjectsOf(first, second), aspect, SAFE);
      expect(back).toBeGreaterThanOrEqual(CAMERA_MIN_BACK);
      expect(back).toBeLessThanOrEqual(CAMERA_MAX_BACK);
    }
  });

  it('pulls back as the fighters separate and holds a minimum when close', () => {
    const wide = 16 / 9;
    const close = frameCamera(subjectsOf([760, 450], [840, 450]), wide, SAFE);
    const apart = frameCamera(subjectsOf([0, 0], [1600, 900]), wide, SAFE);
    expect(close.back).toBe(CAMERA_MIN_BACK);
    expect(apart.back).toBeGreaterThan(close.back * 1.4);
  });

  it('follows the midpoint', () => {
    const wide = 16 / 9;
    const left = frameCamera(subjectsOf([200, 450], [300, 450]), wide, SAFE);
    const right = frameCamera(subjectsOf([1300, 450], [1400, 450]), wide, SAFE);
    const near = frameCamera(subjectsOf([800, 800], [900, 800]), wide, SAFE);
    const far = frameCamera(subjectsOf([800, 100], [900, 100]), wide, SAFE);
    expect(left.side).toBeLessThan(right.side);
    expect(near.rise).toBeLessThan(far.rise);
    const seen = projectPoint(right, worldToSceneX(1350), 0, 0, wide);
    expect(Math.abs(seen.x)).toBeLessThan(0.5);
  });

  it('does not depend on the order of the fighters', () => {
    const one = frameCamera(subjectsOf([300, 100], [900, 700]), 16 / 9, SAFE);
    const two = frameCamera(subjectsOf([900, 700], [300, 100]), 16 / 9, SAFE);
    expect(two.side).toBeCloseTo(one.side);
    expect(two.back).toBeCloseTo(one.back);
    expect(two.yaw).toBeCloseTo(one.yaw);
  });

  it('keeps the yaw limited and mirrored about the arena centre', () => {
    for (const [first, second] of PAIRS) {
      const pose = frameCamera(subjectsOf(first, second), 16 / 9, SAFE);
      expect(Math.abs(pose.yaw)).toBeLessThanOrEqual(CAMERA_MAX_YAW);
    }
    const left = frameCamera(subjectsOf([100, 450], [300, 450]), 16 / 9, SAFE);
    const right = frameCamera(subjectsOf([1300, 450], [1500, 450]), 16 / 9, SAFE);
    expect(left.yaw).toBeCloseTo(-right.yaw);
    expect(left.yaw).not.toBeCloseTo(0);
  });

  it('never inverts the world axes on screen at any pose', () => {
    for (const aspect of ASPECTS) {
      for (const [first, second] of PAIRS) {
        const pose = frameCamera(subjectsOf(first, second), aspect, SAFE);
        const at = (x: number, z: number) => projectPoint(pose, x, 0, z, aspect);
        for (const [x, z] of [
          [-8, -4.5],
          [8, 4.5],
          [0, 0],
        ] as const) {
          expect(at(x + 0.1, z).x).toBeGreaterThan(at(x, z).x);
          expect(at(x, z - 0.1).y).toBeGreaterThan(at(x, z).y);
        }
      }
    }
  });

  it('tilts about 30 degrees', () => {
    expect(CAMERA_TILT_DEGREES).toBeGreaterThanOrEqual(25);
    expect(CAMERA_TILT_DEGREES).toBeLessThanOrEqual(35);
    const ray = viewRay({ yaw: 0, side: 0, rise: 0, back: 20 }, 16 / 9, 0, 0);
    const pitch = (Math.asin(-ray.dirY) * 180) / Math.PI;
    expect(pitch).toBeCloseTo(CAMERA_TILT_DEGREES);
  });
});

describe('a live zone in the frame', () => {
  const zone = (
    originX: number,
    originZ: number,
    dirX: number,
    dirZ: number,
    far: number,
  ): Telegraph => ({
    owner: 0,
    moveId: 'x',
    originX,
    originZ,
    dirX,
    dirZ,
    near: 0,
    far,
    halfDepth: 140,
    activeTick: 10,
    endTick: 20,
  });

  it.each(ASPECTS)('keeps every part of the zone on the floor in frame, aspect %f', (aspect) => {
    const telegraph = zone(1500, 800, -800, -600, 900);
    const subjects = subjectsOf([1500, 800], [1400, 700]);
    const before = frameCamera(subjects, aspect, SAFE).back;
    subjects.addZone(telegraph);
    const pose = frameCamera(subjects, aspect, SAFE);
    expect(pose.back).toBeGreaterThanOrEqual(before);
    const farX = worldToSceneX(1500 - 720);
    const farZ = worldToSceneZ(800 - 540);
    expect(inSafeFrame(pose, [farX, 0, farZ], aspect)).toBe(true);
  });

  it('clips the zone to the floor, so one that leaves the arena does not zoom further', () => {
    const outside = subjectsOf([100, 450], [300, 450]);
    outside.addZone(zone(100, 450, -1000, 0, 2000));
    const pose = frameCamera(outside, 16 / 9, SAFE);
    expect(pose.back).toBeLessThan(CAMERA_MAX_BACK);
    for (let i = 0; i < outside.count; i++) {
      expect(Math.abs(outside.coords[i * 3] ?? 0)).toBeLessThanOrEqual(9);
      expect(Math.abs(outside.coords[i * 3 + 2] ?? 0)).toBeLessThanOrEqual(5.5);
    }
  });
});

describe('followPose', () => {
  const from: CameraPose = { yaw: 0.1, side: -4, rise: 2, back: 12 };
  const to: CameraPose = { yaw: -0.1, side: 5, rise: 0, back: 22 };

  it('is independent of how time is split into frames', () => {
    const inOne = { ...from };
    followPose(inOne, to, smoothingFactor(CAMERA_RATE, 4));
    const inFour = { ...from };
    for (let i = 0; i < 4; i++) followPose(inFour, to, smoothingFactor(CAMERA_RATE, 1));
    const inEight = { ...from };
    for (let i = 0; i < 8; i++) followPose(inEight, to, smoothingFactor(CAMERA_RATE, 0.5));
    for (const key of ['yaw', 'side', 'rise', 'back'] as const) {
      expect(inFour[key]).toBeCloseTo(inOne[key], 9);
      expect(inEight[key]).toBeCloseTo(inOne[key], 9);
    }
  });

  it('stays still for no elapsed time and reaches the target in the end', () => {
    const still = { ...from };
    followPose(still, to, smoothingFactor(CAMERA_RATE, 0));
    expect(still).toEqual(from);
    const settled = { ...from };
    followPose(settled, to, smoothingFactor(CAMERA_RATE, 2000));
    expect(settled.back).toBeCloseTo(to.back);
  });

  it('follows more gently under reduced motion', () => {
    expect(CAMERA_REDUCED_RATE).toBeLessThan(CAMERA_RATE);
    expect(CAMERA_REDUCED_RATE).toBeGreaterThan(0);
  });
});

describe('holdInFrame', () => {
  it.each(ASPECTS)('brings fighters back into frame from a lagging pose, aspect %f', (aspect) => {
    for (const [first, second] of PAIRS) {
      const subjects = subjectsOf(first, second);
      const lagging: CameraPose = { yaw: 0, side: 0, rise: 0, back: CAMERA_MIN_BACK };
      holdInFrame(lagging, subjects, aspect, SAFE);
      expectFramed(lagging, first, aspect);
      expectFramed(lagging, second, aspect);
    }
  });

  it('leaves a pose that already frames them untouched', () => {
    const subjects = subjectsOf([300, 200], [900, 700]);
    const pose = frameCamera(subjects, 16 / 9, SAFE);
    const held = { ...pose };
    holdInFrame(held, subjects, 16 / 9, SAFE);
    expect(held.back).toBeCloseTo(pose.back, 9);
    expect(held.side).toBeCloseTo(pose.side, 9);
    expect(held.rise).toBeCloseTo(pose.rise, 9);
  });
});

describe('a zone starting during a fight', () => {
  /** The three replays where the camera cut hardest: attacker first, in world units. */
  const REPLAYS: ReadonlyArray<readonly [string, string, Spot, Spot]> = [
    ['akhil', 'mody', [1461, 520], [1389, 327]],
    ['mody', 'cyber', [310, 498], [340, 344]],
    ['ribbon', 'mody', [243, 426], [348, 217]],
    ['akhil', 'mody', [1389, 327], [1461, 520]],
    ['mody', 'cyber', [340, 344], [310, 498]],
    ['ribbon', 'mody', [348, 217], [243, 426]],
  ];
  const VIEWS: ReadonlyArray<readonly [number, number]> = [
    [1280, 720],
    [844, 390],
  ];
  const PRESS: InputFrame = { ...NO_INPUT, super: true };

  /** Runs a super from its press to its first active tick, returning the biggest step. */
  function replay(
    [attacker, defender, first, second]: (typeof REPLAYS)[number],
    [width, height]: (typeof VIEWS)[number],
    reduced: boolean,
  ): { largest: number; pose: CameraPose; state: MatchState; safe: SafeFrame; aspect: number } {
    let state = createMatch({ fighterIds: [attacker, defender], seed: 7 });
    while (state.phase !== 'fight') state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    state.fighters[0].x = first[0];
    state.fighters[0].z = first[1];
    state.fighters[1].x = second[0];
    state.fighters[1].z = second[1];
    state.fighters[0].super = SUPER_MAX;
    const aspect = width / height;
    const safe = safeFrameFor(width, height, true);
    const wanted = new FrameSubjects();
    const held = new FrameSubjects();
    const load = (current: MatchState): void => {
      wanted.clear();
      held.clear();
      for (const fighter of current.fighters) {
        wanted.addFighter(worldToSceneX(fighter.x), worldToSceneZ(fighter.z));
        held.addFighter(worldToSceneX(fighter.x), worldToSceneZ(fighter.z));
      }
      for (const telegraph of current.telegraphs) {
        wanted.addZone(telegraph);
        if (current.tick >= telegraph.activeTick) held.addZone(telegraph);
      }
    };
    load(state);
    const pose = frameCamera(wanted, aspect, safe);
    let largest = 0;
    let pressed = false;
    for (let i = 0; i < 200; i++) {
      state = stepMatch(state, [pressed ? NO_INPUT : PRESS, NO_INPUT]);
      pressed = true;
      load(state);
      const before = { ...pose };
      stepCamera(pose, frameCamera(wanted, aspect, safe), held, aspect, safe, 1, {
        zonesLive: state.telegraphs.length > 0,
        reduced,
      });
      for (const key of ['side', 'rise', 'back'] as const) {
        largest = Math.max(largest, Math.abs(pose[key] - before[key]));
      }
      const zone = state.telegraphs[0];
      if (zone !== undefined && state.tick >= zone.activeTick) break;
    }
    return { largest, pose, state, safe, aspect };
  }

  it.each(
    REPLAYS.flatMap((replayCase) =>
      VIEWS.flatMap((view) =>
        [false, true].map(
          (reduced) =>
            [replayCase[0], replayCase[2][0], view[1], reduced, replayCase, view] as const,
        ),
      ),
    ),
  )(
    '%s from x %i at height %i, reduced %s: no cut, and framed by the active tick',
    (_a, _x, _h, reduced, replayCase, view) => {
      const { largest, pose, state, safe, aspect } = replay(replayCase, view, reduced);
      const limit = reduced ? CAMERA_REDUCED_ZONE_MAX_STEP : CAMERA_ZONE_MAX_STEP;
      expect(largest).toBeLessThanOrEqual(limit + EPSILON);
      const zone = state.telegraphs[0];
      if (zone === undefined) throw new RangeError('the super made no zone');
      expect(getMove(zone.moveId).kind).toBe('super');
      expect(state.tick).toBe(zone.activeTick);
      for (const [x, z] of zoneOnFloor(zone)) {
        const seen = projectPoint(pose, worldToSceneX(x), 0, worldToSceneZ(z), aspect);
        expect(seen.x).toBeGreaterThanOrEqual(-1 + 2 * safe.left - EPSILON);
        expect(seen.x).toBeLessThanOrEqual(1 - 2 * safe.right + EPSILON);
        expect(seen.y).toBeGreaterThanOrEqual(-1 + 2 * safe.bottom - EPSILON);
        expect(seen.y).toBeLessThanOrEqual(1 - 2 * safe.top + EPSILON);
      }
    },
  );

  it('caps a step by the ticks it covers, and is gentler under reduced motion', () => {
    expect(CAMERA_REDUCED_ZONE_MAX_STEP).toBeLessThan(CAMERA_ZONE_MAX_STEP);
    const subjects = subjectsOf([800, 450], [900, 450]);
    const pose: CameraPose = { yaw: 0, side: 0, rise: 0, back: CAMERA_MAX_BACK };
    const target: CameraPose = { yaw: 0, side: 0, rise: 0, back: CAMERA_MIN_BACK };
    stepCamera(pose, target, subjects, 16 / 9, SAFE, 2, { zonesLive: true, reduced: false });
    expect(CAMERA_MAX_BACK - pose.back).toBeCloseTo(2 * CAMERA_ZONE_MAX_STEP);
  });

  it('eases at the normal rate when no zone is live', () => {
    const subjects = subjectsOf([800, 450], [900, 450]);
    const pose: CameraPose = { yaw: 0, side: 0, rise: 0, back: 30 };
    const target: CameraPose = { yaw: 0, side: 0, rise: 0, back: 20 };
    stepCamera(pose, target, subjects, 16 / 9, SAFE, 1, { zonesLive: false, reduced: false });
    expect(pose.back).toBeCloseTo(30 - 10 * CAMERA_RATE);
  });
});

describe('the on-screen key sizes', () => {
  it('match the clamps in styles.css, which is what really sizes the keys', () => {
    expect(STYLES).toContain(`--screen-key-size: ${SCREEN_KEY_CSS.size};`);
    expect(STYLES).toContain(`--screen-key-gap: ${SCREEN_KEY_CSS.gap};`);
  });
});

describe('safeFrameFor', () => {
  it.each([
    [1280, 720],
    [844, 390],
    [1920, 1080],
    [390, 844],
  ])('keeps the HUD band clear at the top at %i by %i', (width, height) => {
    const safe = safeFrameFor(width, height, false);
    expect(safe.top * height).toBeGreaterThanOrEqual(70);
    expect(safe.top).toBeLessThan(0.4);
  });

  it('keeps fighters clear of the on-screen keys, beside them in landscape, above in portrait', () => {
    const phone = safeFrameFor(844, 390, true);
    expect(phone.left * 844).toBeGreaterThanOrEqual(152);
    expect(phone.right * 844).toBeGreaterThanOrEqual(152);
    const desk = safeFrameFor(1280, 720, true);
    expect(desk.left * 1280).toBeGreaterThanOrEqual(192);
    expect(safeFrameFor(1280, 720, false).left).toBeLessThan(desk.left);
    const tall = safeFrameFor(390, 844, true);
    expect(tall.bottom * 844).toBeGreaterThanOrEqual(152);
    expect(tall.left).toBeLessThan(0.1);
  });
});
