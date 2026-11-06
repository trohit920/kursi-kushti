/**
 * Which quality tier is live: one value the views read when they build and listen to afterward. The
 * automatic switcher and the dev override both set it here, so neither needs to know who draws.
 */

import {
  DEFAULT_QUALITY_TIER,
  QUALITY_TIERS,
  type QualityConfig,
  type QualityTier,
} from './quality';

/** Hears about a change of tier. */
export type QualityListener = (config: QualityConfig) => void;

let activeTier: QualityTier = DEFAULT_QUALITY_TIER;
const listeners = new Set<QualityListener>();

/** The live tier's name. */
export function activeQualityTier(): QualityTier {
  return activeTier;
}

/** What the live tier spends. */
export function activeQuality(): QualityConfig {
  return QUALITY_TIERS[activeTier];
}

/** Changes the live tier and tells everyone who draws; the same tier again does nothing. */
export function setActiveQuality(tier: QualityTier): void {
  if (tier === activeTier) return;
  activeTier = tier;
  for (const listener of listeners) listener(QUALITY_TIERS[tier]);
}

/** Starts listening for tier changes; the result stops it. */
export function onQualityChange(listener: QualityListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
