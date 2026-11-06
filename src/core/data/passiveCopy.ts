/**
 * Display name and one-line effect of every passive. It is plain data beside the fighter
 * definitions, and the Record type makes the compiler demand an entry for each passive.
 */

import type { PassiveId } from '../types';

/** What the select screen says about a passive. */
export interface PassiveCopy {
  name: string;
  line: string;
}

/** Copy of every passive in the roster. */
export const PASSIVE_COPY: Readonly<Record<PassiveId, PassiveCopy>> = {
  onARoll: { name: 'On a Roll', line: 'Unanswered hits stack bonus damage.' },
  firewallPatch: {
    name: 'Firewall Patch',
    line: 'A shield soaks up damage, then recharges on a cooldown.',
  },
  thickSkin: {
    name: 'Thick Skin',
    line: 'Takes less damage and sometimes will not flinch, but walks slowly.',
  },
  familySeat: { name: 'Family Seat', line: 'Survives one lethal hit per match.' },
  homeTurf: { name: 'Home Turf', line: 'Hits harder on their home half of the arena.' },
  redTape: { name: 'Red Tape', line: 'Landed hits slow the opponent.' },
  hostelHustle: {
    name: 'Hostel Hustle',
    line: 'Faster, with a quicker special recharge, but less health.',
  },
  retake: { name: 'Retake', line: 'Wider perfect-block window and a bigger reward for it.' },
};
