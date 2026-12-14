import { DIFFICULTIES, type GameplayDifficultyTier } from './gameplayDifficulty';
import { createStoredPreference, storedRecord, type PreferenceStorage } from '../storage/storedPreference';

/** The best final score per difficulty. Kept in this browser only; it is never sent anywhere. */
type PersonalBests = Record<GameplayDifficultyTier, number>;

function readBest(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

const preference = createStoredPreference<PersonalBests>('space-explorer.personalBest.v1', (stored) => {
  const record = storedRecord(stored);
  return {
    low: readBest(record.low),
    normal: readBest(record.normal),
    high: readBest(record.high),
    nightmare: readBest(record.nightmare),
  };
});

/**
 * The browser's bests, taking the higher of what this tab remembers and what storage now holds:
 * another tab may have set a best since this one last looked, and a best this tab could not save
 * (storage full or blocked) must not be forgotten either.
 */
function freshestBests(): PersonalBests {
  const remembered = preference.get();
  const stored = preference.reload();
  return {
    low: Math.max(remembered.low, stored.low),
    normal: Math.max(remembered.normal, stored.normal),
    nightmare: Math.max(remembered.nightmare, stored.nightmare),
    high: Math.max(remembered.high, stored.high),
  };
}

export interface RunScoreResult {
  /** The best score on this difficulty, counting this run. */
  best: number;
  /** True when this run set or matched the best with a score above zero. */
  isNewBest: boolean;
}

/** True when the player has recorded any score on High difficulty in this browser. */
export function hasHighPersonalBest(storage?: PreferenceStorage | null): boolean {
  const bests = storage === undefined ? freshestBests() : preference.get(storage);
  return bests.high > 0;
}

/**
 * Records a finished run's score and reports how it compares. Safe to call again for the same run (a
 * summary screen is rebuilt when the window resizes): the result stays the same.
 */
export function recordRunScore(
  score: number,
  tier: GameplayDifficultyTier,
  storage?: PreferenceStorage | null
): RunScoreResult {
  const bests = storage === undefined ? freshestBests() : preference.get(storage);
  const finalScore = readBest(score);
  const previous = DIFFICULTIES.includes(tier) ? bests[tier] : 0;
  if (finalScore > previous) preference.set({ ...bests, [tier]: finalScore }, storage);
  return { best: Math.max(previous, finalScore), isNewBest: finalScore > 0 && finalScore >= previous };
}
