/**
 * Scripted player 1: walks to the opponent, lines up in depth, then throws a rhythm of punches and
 * kicks with pauses, so both sides trade hits with the game's AI. Keys are held across whole frames
 * (two game ticks), and attack buttons are tapped for one frame so each tap is a fresh press.
 * Modes let a shot ask for blocking (parry on the foe's attack start, for perfect blocks) or stillness.
 */

const KEY = {
  left: 'KeyA',
  right: 'KeyD',
  up: 'KeyW',
  down: 'KeyS',
  jump: 'Space',
  punch: 'KeyJ',
  kick: 'KeyK',
  special: 'KeyL',
  super: 'KeyI',
  parry: 'ShiftLeft',
};
/** Feet gap at which player 1 stops walking in and starts swinging, in world units. */
const STRIKE_GAP = 120;
/** Depth difference player 1 corrects while walking in, in world units. */
const DEPTH_SLACK = 20;
/** Gap across and in depth inside which player 1 swings, in world units. */
const REACH_X = 150;
const REACH_Z = 35;
/** Frame pattern of one attack cycle (30 fps frames): null is a pause. */
const RHYTHM = ['punch', null, 'punch', null, 'kick', null, null, null, null, null, null, null,
  'kick', null, 'punch', null, null, null, null, null, null, null, null, null];
const ATTACK_ACTIONS = new Set(['attack']);
/** Lead in clean hits at which player 1 stops swinging and lets the AI answer, for an even trade. */
const MAX_LEAD = 2;

/** Holds exactly the wanted keys on the page, pressing and releasing only what changed. */
export function keyHolder(page) {
  const held = new Set();
  return async (wanted) => {
    for (const code of [...held]) {
      if (!wanted.has(code)) {
        await page.keyboard.up(code);
        held.delete(code);
      }
    }
    for (const code of wanted) {
      if (!held.has(code)) {
        await page.keyboard.down(code);
        held.add(code);
      }
    }
  };
}

/** Keys that walk me toward the foe and line up in depth; empty when close enough. */
function approachKeys(me, foe, gap) {
  const keys = new Set();
  const dx = foe.x - me.x;
  const dz = foe.z - me.z;
  if (Math.abs(dx) > gap) keys.add(dx > 0 ? KEY.right : KEY.left);
  if (Math.abs(dz) > DEPTH_SLACK) keys.add(dz > 0 ? KEY.down : KEY.up);
  return keys;
}

/**
 * Builds a frame hook. modeAt(frameIndex) returns 'fight' (default), 'block' (stand and parry each
 * attack the foe starts, until one perfect block lands), 'press' (fight, ignoring the even-trade
 * lead), 'idle' (hands off), or a button name to tap
 * once on that frame.
 */
export function createPilot(page, modeAt = () => 'fight') {
  const hold = keyHolder(page);
  let rhythmIndex = 0;
  let lastTap = -2;
  let foeWasAttacking = false;
  let lead = 0;
  let perfectBlocks = 0;
  return async (frame, snapshot) => {
    for (const event of snapshot?.events ?? []) {
      if (event.type === 'perfectBlock' && event.defender === 0) perfectBlocks += 1;
      if (event.type !== 'hit' || event.blocked) continue;
      lead += event.attacker === 0 ? 1 : -1;
    }
    const asked = modeAt(frame);
    const mode = asked === 'block' && perfectBlocks > 0 ? 'fight' : asked;
    const fighters = snapshot?.fighters ?? [];
    if (fighters.length < 2 || mode === 'idle') {
      await hold(new Set());
      return;
    }
    const [me, foe] = fighters;
    const keys = new Set();
    const foeAttacking = ATTACK_ACTIONS.has(foe.action);
    if (KEY[mode] !== undefined && frame - lastTap > 1) {
      keys.add(KEY[mode]);
      lastTap = frame;
    } else if (mode === 'block') {
      const close = approachKeys(me, foe, STRIKE_GAP + 40);
      if (foeAttacking && !foeWasAttacking) keys.add(KEY.parry);
      else for (const key of close) keys.add(key);
    } else if (mode === 'fight' || mode === 'press') {
      for (const key of approachKeys(me, foe, STRIKE_GAP)) keys.add(key);
      const inReach = Math.abs(foe.x - me.x) < REACH_X && Math.abs(foe.z - me.z) < REACH_Z;
      if (inReach && (lead < MAX_LEAD || mode === 'press')) {
        const beat = RHYTHM[rhythmIndex % RHYTHM.length];
        rhythmIndex += 1;
        if (beat !== null && frame - lastTap > 1) {
          keys.add(KEY[beat]);
          lastTap = frame;
        }
      }
    }
    foeWasAttacking = foeAttacking;
    await hold(keys);
  };
}
