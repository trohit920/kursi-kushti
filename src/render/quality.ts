/**
 * The render quality tiers, as pure data: what each of high, medium and low spends on pixels, shadows,
 * reflections, crowd and textures, and small helpers that read them. Nothing here touches Three.js, so
 * the automatic switcher can reason about tiers with no renderer around.
 */

/** A level of render quality. */
export type QualityTier = 'high' | 'medium' | 'low';

/** What one tier spends. */
export interface QualityConfig {
  /** Highest device pixel ratio a renderer uses. */
  maxPixelRatio: number;
  /** Share of that ratio actually drawn, so a tier saves pixels even on a ratio of one display. */
  renderScale: number;
  /** Side of the key light's shadow map in texels; 0 means no real shadows, and blobs instead. */
  shadowMapSize: number;
  /** Softness of a shadow's edge, in shadow map texels. */
  shadowRadius: number;
  /** The shadow map is redrawn once in this many frames. */
  shadowEvery: number;
  /** Multiplies an arena's own reflection strength. */
  envIntensity: number;
  /** Share of the crowd's seats that are filled, above 0 and up to 1. */
  crowdDensity: number;
  /** Side of the procedural floor and set textures in texels; applies from the next arena built. */
  textureSize: number;
  /** Most samples a floor texture may take at a grazing angle. */
  anisotropy: number;
  /** Whether a hidden fighter shows as a tinted silhouette; feet rings remain the fallback. */
  xray: boolean;
}

/** All tiers, best first. */
export const QUALITY_TIER_ORDER: readonly QualityTier[] = ['high', 'medium', 'low'];

/** The tier a session starts on. */
export const DEFAULT_QUALITY_TIER: QualityTier = 'high';

/** What each tier spends. */
export const QUALITY_TIERS: Readonly<Record<QualityTier, QualityConfig>> = {
  high: {
    maxPixelRatio: 2,
    renderScale: 1,
    shadowMapSize: 2048,
    shadowRadius: 2.5,
    shadowEvery: 1,
    envIntensity: 1,
    crowdDensity: 1,
    textureSize: 1024,
    anisotropy: 8,
    xray: true,
  },
  medium: {
    maxPixelRatio: 1.5,
    renderScale: 0.85,
    shadowMapSize: 1024,
    shadowRadius: 2,
    shadowEvery: 2,
    envIntensity: 1,
    crowdDensity: 0.7,
    textureSize: 512,
    anisotropy: 4,
    xray: true,
  },
  low: {
    maxPixelRatio: 1,
    renderScale: 0.7,
    shadowMapSize: 0,
    shadowRadius: 0,
    shadowEvery: 1,
    envIntensity: 0.85,
    crowdDensity: 0.45,
    textureSize: 256,
    anisotropy: 1,
    xray: false,
  },
};

/** Whether a value names a tier. */
export function isQualityTier(value: unknown): value is QualityTier {
  return QUALITY_TIER_ORDER.some((tier) => tier === value);
}

/** The pixel ratio to draw at on a device: the capped ratio, never below one, times the tier's scale. */
export function pixelRatioFor(config: QualityConfig, devicePixelRatio: number): number {
  return Math.max(1, Math.min(devicePixelRatio, config.maxPixelRatio)) * config.renderScale;
}

/** Whether a tier stands in soft blobs for real shadows. */
export function usesBlobShadows(config: QualityConfig): boolean {
  return config.shadowMapSize === 0;
}

/** How many of a crowd's seats are filled at a density; any crowd keeps at least one person. */
export function crowdSeatsShown(total: number, density: number): number {
  if (total === 0) return 0;
  return Math.max(1, Math.round(total * density));
}

/** What a browser says about the device; null where it does not say. */
export interface DeviceHints {
  deviceMemoryGb: number | null;
  cores: number | null;
  /** True for a finger rather than a mouse, which here stands for a phone or tablet. */
  coarsePointer: boolean;
  pixelRatio: number;
}

/** A phone never draws above this ratio. */
const PHONE_MAX_PIXEL_RATIO = 2;
/** A phone's shadow map never goes above this side, in texels. */
const PHONE_MAX_SHADOW_MAP = 1024;
/** Memory at or under which any device starts on low, in gigabytes. */
const LOW_MEMORY_GB = 2;
/** Memory at or under which a phone starts on low and a desktop on medium, in gigabytes. */
const MODEST_MEMORY_GB = 4;
/** Phones report at most this much memory at or under which they count as modest, in gigabytes. */
const MODEST_PHONE_MEMORY_GB = 3;
/** Cores at or under which a phone starts on low and a desktop on medium. */
const FEW_CORES = 4;
/** Cores at or under which a desktop with a very sharp screen starts on medium. */
const LAPTOP_CORES = 8;
/** A desktop pixel ratio above this has about three times the pixels to fill. */
const SHARP_PIXEL_RATIO = 1.5;

/** The tier to start on, cautious on phones; the governor moves it from there. */
export function startingTier(hints: DeviceHints): QualityTier {
  const { deviceMemoryGb: memory, cores, coarsePointer, pixelRatio } = hints;
  if (memory !== null && memory <= LOW_MEMORY_GB) return 'low';
  if (coarsePointer) {
    const modest =
      (memory !== null && memory <= MODEST_PHONE_MEMORY_GB) ||
      (cores !== null && cores <= FEW_CORES);
    return modest ? 'low' : 'medium';
  }
  const smallDesktop =
    (memory !== null && memory <= MODEST_MEMORY_GB) || (cores !== null && cores <= FEW_CORES);
  const sharpLaptop = pixelRatio > SHARP_PIXEL_RATIO && cores !== null && cores <= LAPTOP_CORES;
  return smallDesktop || sharpLaptop ? 'medium' : 'high';
}

/** A tier as a device may spend it: a phone keeps its ratio and shadow map within limits. */
export function capForDevice(config: QualityConfig, hints: DeviceHints): QualityConfig {
  if (!hints.coarsePointer) return config;
  return {
    ...config,
    maxPixelRatio: Math.min(config.maxPixelRatio, PHONE_MAX_PIXEL_RATIO),
    shadowMapSize: Math.min(config.shadowMapSize, PHONE_MAX_SHADOW_MAP),
  };
}
