import { getBrowserStorage, type PreferenceStorage } from '../storage/storedPreference';

// Preserve old checkpoint and personal-best keys.
export const DIFFICULTIES = ['low', 'normal', 'high', 'elite', 'nightmare'] as const;
export type GameplayDifficultyTier = (typeof DIFFICULTIES)[number];
export const difficultyNames = {
  low: 'Explorer',
  normal: 'Pilot',
  high: 'Veteran',
  elite: 'Elite',
  nightmare: 'Nightmare',
};
export function isVeteran(tier: GameplayDifficultyTier) {
  return tier !== 'normal' && tier !== 'low';
}

export const GAMEPLAY_DIFFICULTY_STORAGE_KEY = 'space-explorer.gameplayDifficulty.v1';

export const difficultyRules = {
  low: { damage: 0.75, pickups: 8, repair: Infinity, rank: 0, pressure: 0, warning: 0, cooldown: 0 },
  normal: { damage: 1, pickups: 5, repair: Infinity, rank: 0, pressure: 0.045, warning: 920, cooldown: 4900 },
  high: { damage: 1.25, pickups: 4, repair: Infinity, rank: 3, pressure: 0.12, warning: 920, cooldown: 4100 },
  elite: { damage: 1.35, pickups: 3, repair: 5, rank: 4, pressure: 0.15, warning: 790, cooldown: 3700 },
  nightmare: { damage: 1.55, pickups: 2, repair: 2, rank: 6, pressure: 0.21, warning: 660, cooldown: 3300 },
} as const;

export function isGameplayDifficultyTier(value: unknown): value is GameplayDifficultyTier {
  return DIFFICULTIES.includes(value as GameplayDifficultyTier);
}

export function getGameplayDifficultyTier(
  storage: PreferenceStorage | null = getBrowserStorage()
): GameplayDifficultyTier {
  try {
    const stored = storage?.getItem(GAMEPLAY_DIFFICULTY_STORAGE_KEY);
    return isGameplayDifficultyTier(stored) ? stored : 'normal';
  } catch {
    return 'normal';
  }
}

export function setGameplayDifficultyTier(
  tier: GameplayDifficultyTier,
  storage: PreferenceStorage | null = getBrowserStorage()
): boolean {
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(GAMEPLAY_DIFFICULTY_STORAGE_KEY, tier);
    return true;
  } catch {
    return false;
  }
}

export function getGameplayDifficultyProfile(storage: PreferenceStorage | null = getBrowserStorage()) {
  const tier = getGameplayDifficultyTier(storage);
  return { tier, hullDamageMultiplier: difficultyRules[tier].damage };
}

/** Capture tactics on deployment. A settings change must never retarget an attack in progress. */
export function combatTactics(sector: number, tier = getGameplayDifficultyTier()) {
  // The same manoeuvres debut earlier on harder routes. No mid-volley retargeting.
  const rank = tier === 'low' ? 0 : sector + difficultyRules[tier].rank;
  return {
    leadSeconds: rank >= 3 ? Math.min(0.28, 0.06 + rank * 0.014) : 0,
    reserveThrust: rank >= 6,
    crossfireShots: rank < 4 ? 0 : rank < 8 ? 2 : rank < 13 ? 3 : 4,
    flank: rank >= 5,
    veteranSpacing: rank < 3 ? 0 : rank < 6 ? 4 : rank < 10 ? 2 : 1,
    reserves: rank >= 7,
    finalSweep: isVeteran(tier) && sector === 14,
  } as const;
}
