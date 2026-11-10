/**
 * Phone play, 4 s: a landscape phone viewport (844x390 CSS px at 3x, touch and mobile on), so the
 * game shows its on-screen joystick and buttons. A Classic match against the AI with the scripted
 * player 1 trading evenly; frames are saved at the phone's native 2532x1170.
 */
import { closePlacement, runFightShot } from '../lib/fightShot.mjs';

/** Frames player 1 stands open at the start, so the AI lands its hits first. */
const OPEN_FRAMES = 50;

export default {
  name: 'phone',
  seed: 702,
  arena: 'rallyGround',
  pair: ['rahool', 'kejri'],
  view: { width: 844, height: 390, scale: 3, mobile: true },
  run(page, dir) {
    return runFightShot(page, dir, {
      arena: this.arena,
      pair: this.pair,
      seconds: 4,
      leadFrames: 10,
      modeAt: (frame) => (frame < OPEN_FRAMES ? 'idle' : 'fight'),
      placement: closePlacement(150),
    });
  },
};
