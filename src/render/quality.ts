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

/** The best tier a phone may reach until a real one has been measured. */
const PHONE_HIGHEST_TIER: QualityTier = 'medium';
/** Painted maps kept where memory is short: every arena's maps at a phone's largest size, in bytes. */
const SHORT_MEMORY_MAP_BYTES = 32 * 1024 * 1024;
/** A phone never draws above this ratio. */
const PHONE_MAX_PIXEL_RATIO = 2;
/** A phone's lowest ratio cap: its small screen looks soft below this, and low tier is cheap. */
const PHONE_MIN_PIXEL_RATIO_CAP = 1.5;
/** The least share of its ratio a phone draws, for the same reason. */
const PHONE_MIN_RENDER_SCALE = 0.85;
/** A phone's shadow map never goes above this side, in texels. */
const PHONE_MAX_SHADOW_MAP = 1024;
/** A phone's maps never go above this side, in texels. */
const PHONE_MAX_TEXTURE = 512;
/** Memory at or under which any device starts on low, in gigabytes. */
const LOW_MEMORY_GB = 2;
/** Share of a crowd kept on a low-memory device, which is the first thing to go. */
const LOW_MEMORY_CROWD_SHARE = 0.5;
/** Memory at or under which a desktop starts on medium, in gigabytes. */
const MODEST_MEMORY_GB = 4;
/** Cores at or under which a desktop starts on medium. */
const FEW_CORES = 4;
/** Cores at or under which a desktop with a very sharp screen starts on medium. */
const LAPTOP_CORES = 8;
/** A desktop pixel ratio above this has about three times the pixels to fill. */
const SHARP_PIXEL_RATIO = 1.5;

/** The tier to start on: every phone starts on low and earns more, as the governor moves it from there. */
export function startingTier(hints: DeviceHints): QualityTier {
  const { deviceMemoryGb: memory, cores, coarsePointer, pixelRatio } = hints;
  if (coarsePointer || (memory !== null && memory <= LOW_MEMORY_GB)) return 'low';
  const smallDesktop =
    (memory !== null && memory <= MODEST_MEMORY_GB) || (cores !== null && cores <= FEW_CORES);
  const sharpLaptop = pixelRatio > SHARP_PIXEL_RATIO && cores !== null && cores <= LAPTOP_CORES;
  return smallDesktop || sharpLaptop ? 'medium' : 'high';
}

/** The best tier a device may step up to: no real phone has been measured above medium yet. */
export function highestTierFor(hints: DeviceHints): QualityTier {
  return hints.coarsePointer ? PHONE_HIGHEST_TIER : 'high';
}

/** The most bytes of painted maps to keep: bounded where memory is short, or open while unknown. */
export function paintedMapBudget(hints: DeviceHints | null): number {
  if (hints === null) return Number.POSITIVE_INFINITY;
  const { deviceMemoryGb: memory, coarsePointer } = hints;
  const short = coarsePointer || (memory !== null && memory <= LOW_MEMORY_GB);
  return short ? SHORT_MEMORY_MAP_BYTES : Number.POSITIVE_INFINITY;
}

/** A tier with the crowd thinned first, on a device short of memory. */
function capForMemory(config: QualityConfig, hints: DeviceHints): QualityConfig {
  const { deviceMemoryGb: memory } = hints;
  if (memory === null || memory > LOW_MEMORY_GB) return config;
  return { ...config, crowdDensity: config.crowdDensity * LOW_MEMORY_CROWD_SHARE };
}

/** A tier as a device may spend it: a phone keeps its pixels, shadows and maps within limits. */
export function capForDevice(config: QualityConfig, hints: DeviceHints): QualityConfig {
  const spared = capForMemory(config, hints);
  if (!hints.coarsePointer) return spared;
  return {
    ...spared,
    maxPixelRatio: Math.min(
      Math.max(spared.maxPixelRatio, PHONE_MIN_PIXEL_RATIO_CAP),
      PHONE_MAX_PIXEL_RATIO,
    ),
    renderScale: Math.max(spared.renderScale, PHONE_MIN_RENDER_SCALE),
    shadowMapSize: Math.min(spared.shadowMapSize, PHONE_MAX_SHADOW_MAP),
    textureSize: Math.min(spared.textureSize, PHONE_MAX_TEXTURE),
  };
}
