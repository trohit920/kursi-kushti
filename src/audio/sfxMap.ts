/**
 * Pure rules that turn simulation events into sound effect ids, and turn the 0..100 volume options
 * into a 0..1 gain. Nothing here touches Web Audio, so the mapping is tested without a browser.
 */

import type { GameEvent } from '../core/types';

/** The sound effects the synthesiser can play. */
export type SfxId =
  | 'hitLight'
  | 'hitHeavy'
  | 'block'
  | 'perfectBlock'
  | 'guardBreak'
  | 'warning'
  | 'ko'
  | 'blip';

/** Every sound effect id, for tests and tools that walk them all. */
export const SFX_IDS: readonly SfxId[] = [
  'hitLight',
  'hitHeavy',
  'block',
  'perfectBlock',
  'guardBreak',
  'warning',
  'ko',
  'blip',
];

/** A landed hit of at least this much damage sounds heavy. */
export const HEAVY_HIT_DAMAGE = 55;
/** Top of the volume option scale. */
export const MAX_VOLUME = 100;

/** Raised if an event type reaches the mapping without a rule; the compiler normally prevents it. */
export class UnmappedEventError extends Error {
  constructor(type: string) {
    super(`No sound rule for event type: ${type}`);
    this.name = 'UnmappedEventError';
  }
}

/** The effect for one event, or null when the event is deliberately silent. */
export function sfxForEvent(event: GameEvent): SfxId | null {
  switch (event.type) {
    case 'hit':
      return event.damage >= HEAVY_HIT_DAMAGE ? 'hitHeavy' : 'hitLight';
    case 'block':
      return 'block';
    case 'perfectBlock':
      return 'perfectBlock';
    case 'guardBreak':
      return 'guardBreak';
    case 'telegraph':
      return 'warning';
    case 'ko':
      return 'ko';
    case 'fighterRise':
      return 'perfectBlock';
    case 'countTick':
    case 'itemSpawn':
      return 'blip';
    case 'floorWarning':
      return 'warning';
    case 'floorShrink':
      return 'guardBreak';
    case 'itemPickup':
    case 'itemSpent':
      return 'block';
    case 'tableBreak':
      return 'hitHeavy';
    // Silent on purpose: the telegraph and hit sounds already cover specials, and the rest is UI.
    case 'roundStart':
    case 'roundEnd':
    case 'matchEnd':
    case 'specialStart':
    case 'superStart':
    case 'passive':
      return null;
    default:
      return assertNever(event);
  }
}

/** Compile-time exhaustiveness guard: a new GameEvent member fails to type-check here. */
function assertNever(event: never): never {
  throw new UnmappedEventError(String((event as { type?: string }).type));
}

/** Clamps a volume option to 0..100; a non-finite value counts as silent. */
function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.min(MAX_VOLUME, Math.max(0, volume));
}

/** Combines the master and a channel volume (each 0..100) into one gain from 0 to 1. */
export function effectiveGain(master: number, channel: number): number {
  return (clampVolume(master) / MAX_VOLUME) * (clampVolume(channel) / MAX_VOLUME);
}
