// Preserve old checkpoint and personal-best keys.
export const DIFFICULTIES = ['low', 'normal', 'high', 'nightmare'] as const;
export type GameplayDifficultyTier = (typeof DIFFICULTIES)[number];
export const difficultyNames = { low: 'Explorer', normal: 'Pilot', high: 'Veteran', nightmare: 'Nightmare' } as const;
export function isVeteran(tier: GameplayDifficultyTier) {
  return tier === 'high' || tier === 'nightmare';
}

export interface GameplayDifficultyProfile {
  tier: GameplayDifficultyTier;
  hullDamageMultiplier: number;
}

export const GAMEPLAY_DIFFICULTY_STORAGE_KEY = 'space-explorer.gameplayDifficulty.v1';

type GameplayDifficultyStorage = Pick<Storage, 'getItem' | 'setItem'>;

const PROFILES: Record<GameplayDifficultyTier, GameplayDifficultyProfile> = {
  low: {
    tier: 'low',
    hullDamageMultiplier: 0.75,
  },
  normal: {
    tier: 'normal',
    hullDamageMultiplier: 1,
  },
  nightmare: { tier: 'nightmare', hullDamageMultiplier: 1.55 },
  high: {
    tier: 'high',
    hullDamageMultiplier: 1.25,
  },
};

export function isGameplayDifficultyTier(value: unknown): value is GameplayDifficultyTier {
  return DIFFICULTIES.includes(value as GameplayDifficultyTier);
}

function getGameplayDifficultyStorage(): GameplayDifficultyStorage | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getGameplayDifficultyTier(
  storage: GameplayDifficultyStorage | null = getGameplayDifficultyStorage()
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
  storage: GameplayDifficultyStorage | null = getGameplayDifficultyStorage()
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

export function getGameplayDifficultyProfile(
  storage: GameplayDifficultyStorage | null = getGameplayDifficultyStorage()
): GameplayDifficultyProfile {
  return PROFILES[getGameplayDifficultyTier(storage)];
}

/** Capture tactics on deployment. A settings change must never retarget an attack in progress. */
export function combatTactics(sector: number, tier = getGameplayDifficultyTier()) {
  // The same manoeuvres debut earlier on harder routes. No mid-volley retargeting.
  const rank = tier === 'low' ? 0 : tier === 'normal' ? sector : tier === 'high' ? sector + 3 : sector + 6;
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
