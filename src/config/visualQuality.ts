import { createStoredPreference, getBrowserStorage, type PreferenceStorage } from '../storage/storedPreference';

// Reuse the saved contrast choice. Only High requested a darker combat lane.
export const dimCombat = createStoredPreference<'on' | 'off'>('space-explorer.flightContrast.v1', (value) =>
  value === 'high' || value === 'on' ? 'on' : 'off'
);

export const QUALITY_TIERS = ['low', 'auto', 'ultra'] as const;
export type VisualQualityTier = (typeof QUALITY_TIERS)[number];
export const qualityNames: Record<VisualQualityTier, string> = {
  low: 'Low',
  auto: 'Auto',
  ultra: 'Ultra',
};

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

const FULL_PROFILE = {
  uiGlowStrength: 1,
  particleBurstScale: 1.15,
  particleQuantityScale: 1,
  menuAtmosphere: 3,
  dynamicLights: 8,
  normalMapLighting: true,
  bloom: 'full',
} as const;

const PROFILES: Record<VisualQualityTier, VisualQualityProfile> = {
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
  auto: { tier: 'auto', ...FULL_PROFILE },
  ultra: { tier: 'ultra', ...FULL_PROFILE },
};

export function getVisualQualityTier(storage: PreferenceStorage | null = getBrowserStorage()): VisualQualityTier {
  try {
    // The retired ultra value predates adaptive rendering. Require a fresh opt-in.
    const stored = storage?.getItem(VISUAL_QUALITY_STORAGE_KEY);
    return stored === 'low' ? 'low' : stored === 'ultra-hd' ? 'ultra' : 'auto';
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
    storage.setItem(VISUAL_QUALITY_STORAGE_KEY, tier === 'ultra' ? 'ultra-hd' : tier);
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

const AUTO_BASE_PIXELS = 5_000_000;
const MAX_RENDER_PIXELS = 8_300_000;

/** Render limits in quarter pixels per CSS pixel. Never shrink a 1x viewport. */
export function densityRange({ width, height }: { width: number; height: number }, dpr: number, maxEdge: number) {
  if (width <= 0 || height <= 0 || !Number.isFinite(dpr) || dpr <= 0 || !Number.isFinite(maxEdge) || maxEdge <= 0) {
    return { base: 4, steps: 0 };
  }
  const max = Math.min(dpr, maxEdge / Math.max(width, height));
  const bound = (scale: number, pixels: number) =>
    Math.max(4, Math.floor(4 * Math.min(scale, max, Math.sqrt(pixels / (width * height)))));
  const base = bound(2, AUTO_BASE_PIXELS);
  return { base, steps: Math.max(0, bound(3, MAX_RENDER_PIXELS) - base) };
}

export function renderScale(
  base: number,
  { pressureLevel, densitySteps }: { pressureLevel: number; densitySteps: number }
) {
  if (pressureLevel >= 3) return 1;
  const reduced = Math.max(4, Math.min(6, base - 1));
  return (pressureLevel >= 2 ? reduced : Math.max(4, base + densitySteps)) / 4;
}
