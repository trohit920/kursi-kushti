/**
 * A choreographed two-player fight: both fighters are driven by keys in a hotseat match, beat by
 * beat. Each beat names the attacker, the move (combo, single hit, special or super) and how the
 * defender answers (takes it, blocks, perfect-blocks or sidesteps), so every clip shows a fair trade.
 * Between beats both close to striking distance and square up.
 */
import { keyHolder } from './pilot.mjs';

const LAYOUTS = [
  { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', punch: 'KeyJ', kick: 'KeyK',
    special: 'KeyL', super: 'KeyI', parry: 'ShiftLeft' },
  { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', punch: 'Comma',
    kick: 'Period', special: 'Slash', super: 'Semicolon', parry: 'ShiftRight' },
];
/** Taps of each move, one entry per frame from the moment the attacker is in reach; null waits. */
const PATTERNS = {
  combo: ['punch', null, 'punch', null, 'kick'],
  single: ['punch'],
  kick: ['kick'],
  special: ['special'],
  super: ['super'],
};
/** Gap across at which an attacker stops walking in, per move, in world units. */
const STRIKE_GAP = { combo: 95, single: 95, kick: 95, special: 220, super: 160 };
/** Gap both keep between beats, in world units. */
const NEUTRAL_GAP = 140;
const DEPTH_SLACK = 18;
/** Frames a sidestep is held once the attacker commits. */
const DODGE_FRAMES = 22;
/** Sidesteps go away from the camera, so the dodger's face stays in view, unless near the back wall. */
const DODGE_MIN_Z = 250;
/** Frames the perfect-block parry is held from the press, which lands on the attacker's first tap. */
const PERFECT_HOLD_FRAMES = 8;
/** Events that show a meter move went off; until one does, the attacker taps again. */
const METER_STARTS = { special: 'specialStart', super: 'superStart' };
/** Frames between retaps of a meter move that has not gone off (busy attacker, still recovering). */
const RETAP_FRAMES = 4;
const SPECIAL_FULL = 1200;
const SUPER_FULL = 2500;

/** Walk keys that bring me to within gap of the foe across, and level in depth. */
function closeIn(layout, me, foe, gap) {
  const keys = [];
  const dx = foe.x - me.x;
  if (Math.abs(dx) > gap) keys.push(dx > 0 ? layout.right : layout.left);
  if (Math.abs(foe.z - me.z) > DEPTH_SLACK) keys.push(foe.z > me.z ? layout.down : layout.up);
  return keys;
}

/** The beat running at a frame, or null between beats. */
function beatAt(beats, frame) {
  return beats.find((beat) => frame >= beat.at && frame < beat.at + beat.len) ?? null;
}

/**
 * Builds the driver. beats: [{ at, len, by: 0|1, move, guard: 'open'|'block'|'perfect'|'dodge' }].
 * Returns hook(frame, snapshot) -> state patch | null (meters filled at a beat's first frame).
 */
export function createDuel(page, beats) {
  const hold = keyHolder(page);
  const progress = new Map();
  return async (frame, snapshot) => {
    const fighters = snapshot?.fighters ?? [];
    const beat = beatAt(beats, frame);
    if (fighters.length < 2) {
      await hold(new Set());
      return null;
    }
    const keys = new Set();
    let patch = null;
    if (beat === null) {
      for (const side of [0, 1]) {
        for (const key of closeIn(LAYOUTS[side], fighters[side], fighters[1 - side], NEUTRAL_GAP)) {
          keys.add(key);
        }
      }
    } else {
      patch = runBeat(beat, frame, fighters, keys, progress, snapshot.events ?? []);
    }
    await hold(keys);
    return patch;
  };
}

/** Adds this frame's keys for a beat; returns a meter patch on the first frame the beat runs. */
function runBeat(beat, frame, fighters, keys, progress, events) {
  const attacker = beat.by;
  const defender = 1 - attacker;
  const layout = LAYOUTS[attacker];
  const guardLayout = LAYOUTS[defender];
  const state = progress.get(beat) ?? { step: 0, firstTap: null, lastTap: -9, started: false };
  progress.set(beat, state);
  const startType = METER_STARTS[beat.move];
  if (events.some((event) => event.type === startType && event.fighter === attacker)) {
    state.started = true;
  }
  const retry = startType !== undefined && !state.started && frame - state.lastTap >= RETAP_FRAMES;
  if (retry && state.step >= PATTERNS[beat.move].length) state.step = 0;
  const pattern = PATTERNS[beat.move];
  const me = fighters[attacker];
  const foe = fighters[defender];
  const walk = closeIn(layout, me, foe, STRIKE_GAP[beat.move]);
  if (state.step < pattern.length) {
    if (walk.length > 0 && state.step === 0) {
      for (const key of walk) keys.add(key);
    } else {
      const button = pattern[state.step];
      state.step += 1;
      if (button !== null && frame - state.lastTap > 1) {
        keys.add(layout[button]);
        state.lastTap = frame;
        state.firstTap ??= frame;
      }
    }
  }
  if (beat.guard === 'block') keys.add(guardLayout.parry);
  const sinceTap = state.firstTap === null ? null : frame - state.firstTap;
  if (beat.guard === 'perfect' && sinceTap !== null && sinceTap < PERFECT_HOLD_FRAMES) {
    keys.add(guardLayout.parry);
  }
  if (beat.guard === 'dodge' && state.firstTap !== null && frame - state.firstTap < DODGE_FRAMES) {
    keys.add(foe.z > DODGE_MIN_Z ? guardLayout.up : guardLayout.down);
  }
  if (state.filled === true) return null;
  state.filled = true;
  const fill = [{}, {}];
  if (beat.move === 'special') fill[attacker] = { special: SPECIAL_FULL };
  if (beat.move === 'super') fill[attacker] = { super: SUPER_FULL };
  return beat.move === 'special' || beat.move === 'super' ? { fighters: fill } : null;
}

/** Evenly spaced alternating beats: a quick way to script a fair exchange. */
export function alternatingBeats({ from, every, count, len, firstBy = 0, move = 'combo' }) {
  return Array.from({ length: count }, (_, i) => ({
    at: from + i * every,
    len,
    by: (firstBy + i) % 2,
    move,
    guard: 'open',
  }));
}
