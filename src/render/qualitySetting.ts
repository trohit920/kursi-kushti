/**
 * Which quality tier is live: one value the views read when they build and listen to afterward. It
 * starts from what the device says, the governor moves it from what frame times say, and a dev override
 * switches the governor off, so nobody else needs to know who draws.
 */

import {
  capForDevice,
  DEFAULT_QUALITY_TIER,
  type DeviceHints,
  highestTierFor,
  paintedMapBudget,
  QUALITY_TIERS,
  type QualityConfig,
  type QualityTier,
  startingTier,
} from './quality';
import { QualityGovernor } from './qualityGovernor';

/** Hears about a change of tier. */
export type QualityListener = (config: QualityConfig) => void;

const COARSE_POINTER_QUERY = '(pointer: coarse)';

let activeTier: QualityTier = DEFAULT_QUALITY_TIER;
let hints: DeviceHints | null = null;
let governor: QualityGovernor | null = new QualityGovernor(DEFAULT_QUALITY_TIER);
const listeners = new Set<QualityListener>();

/** What a tier spends on this device. */
function configOf(tier: QualityTier): QualityConfig {
  const config = QUALITY_TIERS[tier];
  return hints === null ? config : capForDevice(config, hints);
}

/** Makes the tier live and tells everyone who draws. */
function adopt(tier: QualityTier): void {
  if (tier === activeTier) return;
  activeTier = tier;
  const config = configOf(tier);
  for (const listener of listeners) listener(config);
}

/** The live tier's name. */
export function activeQualityTier(): QualityTier {
  return activeTier;
}

/** What the live tier spends. */
export function activeQuality(): QualityConfig {
  return configOf(activeTier);
}

/** The most bytes of painted maps this device should keep. */
export function paintedMapLimit(): number {
  return paintedMapBudget(hints);
}

/** Reads the device's hints and picks the starting tier; call once at boot, before anything draws. */
export function startQualityFromDevice(): void {
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  hints = {
    deviceMemoryGb: deviceMemory ?? null,
    cores: navigator.hardwareConcurrency || null,
    coarsePointer: window.matchMedia(COARSE_POINTER_QUERY).matches,
    pixelRatio: window.devicePixelRatio,
  };
  const tier = startingTier(hints);
  governor = new QualityGovernor(tier, highestTierFor(hints));
  activeTier = tier;
  document.addEventListener('visibilitychange', () => governor?.forgetRecent());
}

/** Gives the governor one match frame's time, in milliseconds; it may change the tier. */
export function noteFrameTime(frameMs: number): void {
  if (document.hidden) return;
  const change = governor?.observe(frameMs) ?? null;
  if (change !== null) adopt(change);
}

/** Forces a tier and switches the governor off, for checks and for measuring. */
export function setActiveQuality(tier: QualityTier): void {
  governor = null;
  adopt(tier);
}

/** Starts listening for tier changes; the result stops it. */
export function onQualityChange(listener: QualityListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
