/**
 * Per-fighter differences in how moves feel: how far a finisher reaches, how fast it starts, and where
 * a special or super lands. Fighters that share a passive engine differ here, so they still play
 * differently. Fighters without an entry (mody, cyber) use the shared base values.
 */

import type { ZoneDef } from '../types';

/** Overrides of one fighter's move frames and zones; any field left out keeps the base value. */
export interface MoveFeel {
  /** Finisher reach in world units. */
  finisherReach?: number;
  /** Finisher startup in ticks. */
  finisherStartup?: number;
  /** Special startup in ticks. */
  specialStartup?: number;
  /** Super startup in ticks. */
  superStartup?: number;
  /** Floor span of the special. */
  specialZone: ZoneDef;
  /** Floor span of the super. */
  superZone: ZoneDef;
}

/** Base zone of every special; mody and cyber use it unchanged. */
export const BASE_SPECIAL_ZONE: ZoneDef = { offset: 40, width: 300 };

/** Base zone of every super; mody and cyber use it unchanged. */
export const BASE_SUPER_ZONE: ZoneDef = { offset: -100, width: 700 };

/** Feel overrides by fighter id. */
export const MOVE_FEEL: Readonly<Record<string, MoveFeel>> = {
  tez: {
    finisherReach: 150,
    finisherStartup: 9,
    specialStartup: 28,
    specialZone: { offset: 80, width: 240 },
    superZone: { offset: -60, width: 640 },
  },
  shaw: {
    finisherReach: 135,
    finisherStartup: 11,
    specialZone: { offset: 20, width: 340 },
    superZone: { offset: -120, width: 740 },
  },
  akhil: {
    finisherReach: 150,
    specialStartup: 32,
    specialZone: { offset: 100, width: 260 },
    superZone: { offset: -80, width: 680 },
  },
  anna: {
    finisherReach: 130,
    finisherStartup: 10,
    superStartup: 64,
    specialZone: { offset: 0, width: 360 },
    superZone: { offset: -140, width: 780 },
  },
  gavel: {
    specialStartup: 34,
    specialZone: { offset: 60, width: 280 },
    superZone: { offset: -100, width: 700 },
  },
  ribbon: {
    finisherReach: 130,
    finisherStartup: 11,
    superStartup: 64,
    specialZone: { offset: -10, width: 380 },
    superZone: { offset: -160, width: 800 },
  },
  kejri: {
    finisherStartup: 9,
    specialZone: { offset: 50, width: 300 },
    superZone: { offset: -90, width: 680 },
  },
  camera: {
    finisherReach: 150,
    specialStartup: 32,
    specialZone: { offset: 120, width: 220 },
    superZone: { offset: -40, width: 600 },
  },
  palti: {
    finisherStartup: 9,
    specialStartup: 28,
    specialZone: { offset: 30, width: 320 },
    superZone: { offset: -110, width: 720 },
  },
  maya: {
    finisherReach: 145,
    superStartup: 56,
    specialZone: { offset: 90, width: 240 },
    superZone: { offset: -100, width: 700 },
  },
  rahool: {
    finisherReach: 135,
    specialStartup: 26,
    specialZone: { offset: 70, width: 260 },
    superZone: { offset: -80, width: 660 },
  },
  cockroach: {
    specialStartup: 34,
    specialZone: { offset: 10, width: 360 },
    superZone: { offset: -120, width: 760 },
  },
};
