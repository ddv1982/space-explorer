import { createStoredPreference, getBrowserStorage, type PreferenceStorage } from '../storage/storedPreference';

// Independent of pixel budget and background motion. Changes apply on resume.
export const flightContrast = createStoredPreference<'cinematic' | 'balanced' | 'high'>(
  'space-explorer.flightContrast.v1',
  (value) => (value === 'cinematic' || value === 'high' ? value : 'balanced')
);

// Preserve the original storage value for players who chose the battery-saving profile.
export const qualityNames = { low: 'Performance', auto: 'Auto', ultra: 'Ultra' };
export type VisualQualityTier = keyof typeof qualityNames;

export interface VisualQualityProfile {
  tier: VisualQualityTier;
  uiGlowStrength: number;
  particleBurstScale: number;
  particleQuantityScale: number;
  menuAtmosphere: number;
  /** Pooled dynamic lights (explosions, engines). 0 keeps the baked-light look only. */
  dynamicLights: number;
  /** Per-pixel lighting using packed shipyard surface maps. */
  normalMapLighting: boolean;
  bloom: 'off' | 'soft' | 'full';
}

export const VISUAL_QUALITY_STORAGE_KEY = 'space-explorer.visualQuality.v1';

const full: VisualQualityProfile = {
  tier: 'auto',
  uiGlowStrength: 1,
  particleBurstScale: 1.15,
  particleQuantityScale: 1,
  menuAtmosphere: 3,
  dynamicLights: 8,
  normalMapLighting: true,
  bloom: 'full',
};

const PROFILES: Record<VisualQualityTier, VisualQualityProfile> = {
  auto: full,
  ultra: { ...full, tier: 'ultra' },
  low: {
    tier: 'low',
    uiGlowStrength: 0.4,
    particleBurstScale: 0.75,
    particleQuantityScale: 0.6,
    menuAtmosphere: 1,
    dynamicLights: 0,
    normalMapLighting: false,
    bloom: 'off',
  },
};

/** Retired Standard and High preferences still read as Auto. */
function parseStoredTier(value: string | null | undefined): VisualQualityTier {
  return value === 'low' || value === 'ultra' ? value : 'auto';
}

export function getVisualQualityTier(storage: PreferenceStorage | null = getBrowserStorage()): VisualQualityTier {
  try {
    return parseStoredTier(storage?.getItem(VISUAL_QUALITY_STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

export function setVisualQualityTier(
  tier: VisualQualityTier,
  storage: PreferenceStorage | null = getBrowserStorage()
): boolean {
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(VISUAL_QUALITY_STORAGE_KEY, tier);
    return true;
  } catch {
    return false;
  }
}

// Pause saves the next boot's choice. Keep the active renderer, lights and frame controller
// on a single profile until reload, with no synchronous storage reads during play.
let activeProfile: VisualQualityProfile | undefined;

export function getVisualQualityProfile(storage?: PreferenceStorage | null): VisualQualityProfile {
  if (storage !== undefined) return PROFILES[getVisualQualityTier(storage)];
  return (activeProfile ??= PROFILES[getVisualQualityTier()]);
}

/** Bound the extra samples on large displays. A 1x desktop always keeps its full viewport. */
export function renderScale(
  { width, height }: { width: number; height: number },
  dpr: number,
  tier: VisualQualityTier,
  { pressureLevel: pressure, headroom }: { pressureLevel: number; headroom: boolean },
  maxEdge: number
): number {
  if (tier === 'low' || pressure >= 3 || dpr <= 1) return 1;
  const ultra = tier === 'ultra';
  const pixels = ultra ? 5_000_000 : 3_200_000;
  const ceiling = pressure >= 2 ? (ultra ? 2 : 1.5) : ultra || headroom ? 3 : 2;
  const limit = Math.min(dpr, ceiling, Math.sqrt(pixels / (width * height)), maxEdge / Math.max(width, height));
  return Math.max(1, Math.floor(limit * 4) / 4);
}
