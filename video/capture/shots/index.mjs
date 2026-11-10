/** Every capture shot, in capture order. */
import { ARENA_SHOTS } from './arenas.mjs';
import { CLOSEUP_SHOTS } from './closeups.mjs';
import fightClassic from './fightClassic.mjs';
import fightNomans from './fightNomans.mjs';
import fightTlc from './fightTlc.mjs';
import phone from './phone.mjs';
import roster from './roster.mjs';

export const SHOTS = [fightClassic, fightTlc, fightNomans, ...ARENA_SHOTS, ...CLOSEUP_SHOTS, roster, phone];
