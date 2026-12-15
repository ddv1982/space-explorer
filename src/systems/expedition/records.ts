import { lastFlight } from '@/config/story/memory';
import { resolution } from '../narrative/consequences';
import { createStoredPreference, storedRecord } from '@/storage/storedPreference';
import { getGameplayDifficultyTier, isVeteran } from '@/config/gameplayDifficulty';
import { recordRunScore } from '@/config/personalBest';
import { unlockShipHull } from '@/config/shipHulls';
import { campaignCleared, surveysFound } from '@/config/expedition';
import { AUTOSAVE_SLOT_ID, deleteSaveSlot } from '../SaveSlotStorage';
import type { PlayerStateData } from '../playerState/types';
import { storyFlight, savePolicy, type Voyage } from './modes';

// Keep one entry per mode and tier. Reading other tabs' records must not erase a local
// improvement when this tab's storage write failed.
const bests: Record<string, { seed: number; score: number }> = {};
const records = createStoredPreference('space-explorer.expeditionBests.v1', (value) => {
  for (const [key, item] of Object.entries(storedRecord(value))) {
    if (!/^(daily|frontier|plus)-(low|normal|high|nightmare)$/.test(key)) continue;
    const { seed, score } = storedRecord(item);
    if (typeof seed !== 'number' || typeof score !== 'number' || !Number.isFinite(score) || score < 0) continue;
    const prior = bests[key];
    const differentDay = prior && key.startsWith('daily-') && seed !== prior.seed;
    if (!prior || (differentDay ? seed > prior.seed : score > prior.score)) bests[key] = { seed, score };
  }
  return bests;
});

export function expeditionBest(v: Voyage, score = 0, tier = getGameplayDifficultyTier()) {
  const book = records.reload();
  const key = v.mode + '-' + tier;
  const entry = book[key];
  const differentDay = entry && v.mode === 'daily' && entry.seed !== v.seed;
  const previous = differentDay ? 0 : (entry?.score ?? 0);
  if (score > previous && (!differentDay || entry.seed < v.seed)) {
    book[key] = { seed: v.seed, score };
    records.set(book);
  }
  return { best: Math.max(score, previous), isNewBest: score > 0 && score >= previous };
}

/** Checks and persists any ship-hull unlocks earned during a sector or at run end. */
export function syncHullUnlocks(
  state: PlayerStateData,
  victory = false,
  tier = state.easiestDifficulty ?? getGameplayDifficultyTier()
) {
  if (victory || state.level >= 8) unlockShipHull('kestrel');
  if (
    (victory && isVeteran(tier)) ||
    surveysFound(state.rescues ?? 0) >= 2 ||
    (state.voyage?.mode === 'frontier' && state.voyage.leg >= 8)
  ) {
    unlockShipHull('bastion');
  }
}

/** Both terminal scenes can be rebuilt on resize, so recording must be idempotent. */
export function finishRun(state: PlayerStateData, score: number, victory: boolean) {
  const { voyage, easiestDifficulty } = state;
  const tier = easiestDifficulty ?? getGameplayDifficultyTier();
  if (victory && storyFlight(voyage)) {
    campaignCleared.set(true);
    lastFlight.set({
      ending: resolution(state).id,
      ferry: state.ferry === 'searching' ? undefined : state.ferry,
      korven: state.korven === 'ally',
    });
    unlockShipHull('leviathan');
    if (isVeteran(tier)) unlockShipHull('eclipse');
  }
  if (savePolicy(voyage) === 'campaign') deleteSaveSlot(AUTOSAVE_SLOT_ID);
  syncHullUnlocks(state, victory, tier);
  return voyage ? expeditionBest(voyage, score, tier) : recordRunScore(score, tier);
}
