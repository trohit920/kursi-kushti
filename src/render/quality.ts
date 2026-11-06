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
  /** Side of the key light's shadow map in texels; 0 means no real shadows, and blobs instead. */
  shadowMapSize: number;
  /** Softness of a shadow's edge, in shadow map texels. */
  shadowRadius: number;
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
    shadowMapSize: 2048,
    shadowRadius: 2.5,
    envIntensity: 1,
    crowdDensity: 1,
    textureSize: 1024,
    anisotropy: 8,
    xray: true,
  },
  medium: {
    maxPixelRatio: 1.5,
    shadowMapSize: 1024,
    shadowRadius: 2,
    envIntensity: 1,
    crowdDensity: 0.7,
    textureSize: 512,
    anisotropy: 4,
    xray: true,
  },
  low: {
    maxPixelRatio: 1,
    shadowMapSize: 0,
    shadowRadius: 0,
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

/** The pixel ratio to draw at on a device, never below one. */
export function pixelRatioFor(config: QualityConfig, devicePixelRatio: number): number {
  return Math.max(1, Math.min(devicePixelRatio, config.maxPixelRatio));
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
