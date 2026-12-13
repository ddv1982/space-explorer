export type GameplayDifficultyTier = 'low' | 'normal' | 'high';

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
  high: {
    tier: 'high',
    hullDamageMultiplier: 1.25,
  },
};

function isGameplayDifficultyTier(value: unknown): value is GameplayDifficultyTier {
  return value === 'low' || value === 'normal' || value === 'high';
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
  const high = tier === 'high' ? sector : 0;
  return {
    leadSeconds: high >= 4 ? 0.16 : 0,
    reserveThrust: high >= 5,
    crossfireShots: high < 5 ? 0 : high < 11 ? 3 : 4,
    flank: high >= 6,
    veteranSpacing: high < 6 ? 0 : high < 10 ? 2 : 1,
    reserves: high >= 8,
    finalSweep: high === 14,
  } as const;
}
