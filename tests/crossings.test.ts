import { advanceToNextLevel } from '../src/systems/expedition/progression';
import { surveyBit, surveysFound } from '../src/config/expedition';
import { expect, test } from 'bun:test';
import { CROSSINGS, crossingPlan, ending, FLIGHT_SECONDS } from '../src/config/crossings';
import { getTotalLevels } from '../src/config/LevelsConfig';
import { getPlayerState, getRunSummary, resetPlayerState, setPlayerState } from '../src/systems/PlayerState';
import { createSaveSlotRecord, AUTOSAVE_SLOT_ID } from '../src/systems/SaveSlotStorage';

test('every passage has reachable optional encounters and a deterministic return route', () => {
  expect(CROSSINGS.length).toBe(getTotalLevels());
  for (let level = 1; level <= getTotalLevels(); level++) {
    const plan = crossingPlan(72, level);
    expect(plan).toEqual(crossingPlan(72, level));
    expect(plan.length).toBeGreaterThanOrEqual(2);
    for (const point of plan) {
      expect(point.x).toBeGreaterThan(0.09);
      expect(point.x).toBeLessThan(0.91);
      expect(point.y).toBeGreaterThan(0.22);
      expect(point.y).toBeLessThan(0.75);
      expect(point.start + 6).toBeLessThan(FLIGHT_SECONDS);
    }
  }
  expect(crossingPlan(72, 5)).toHaveLength(3);
});
test('two contacts grant a single launch shield. A fold alone never counts as a second contact', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 72);
  const first = getPlayerState(registry);
  const passages = surveyBit(1, 0) | surveyBit(1, 1) | surveyBit(2, 0) | surveyBit(2, 2);
  setPlayerState(registry, { ...first, passages });
  advanceToNextLevel(registry);
  const save = createSaveSlotRecord(AUTOSAVE_SLOT_ID, getPlayerState(registry), getRunSummary(registry));
  expect(save.playerState).toMatchObject({ level: 2, passages, currentShields: 1 });
  advanceToNextLevel(registry);
  expect(getPlayerState(registry).currentShields).toBe(0);
  resetPlayerState(registry, 72);
  expect(getPlayerState(registry).passages).toBeUndefined();
});
test('late discoveries survive a checkpoint alongside all original flags without aliasing earlier contacts', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 91);
  const first = getPlayerState(registry);
  const original = 2 ** 30 - 1;
  const passages = original + surveyBit(12, 0) + surveyBit(12, 1);
  setPlayerState(registry, {
    ...first,
    level: 12,
    passages,
    surveys: original + surveyBit(14, 2),
    rescues: 2 ** 12,
    freed: 5,
  });
  advanceToNextLevel(registry);
  const save = createSaveSlotRecord(AUTOSAVE_SLOT_ID, getPlayerState(registry), getRunSummary(registry));
  expect(save.playerState).toMatchObject({
    level: 13,
    passages,
    surveys: original + 2 ** 41,
    freed: 5,
    rescues: 4096,
    currentShields: 1,
  });
  advanceToNextLevel(registry);
  expect(getPlayerState(registry).currentShields).toBe(0);
});
test('homecoming remembers earlier folds as well as late discoveries', () => {
  const convoy =
    surveyBit(10, 1) | surveyBit(10, 0) | surveyBit(9, 0) | surveyBit(9, 1) | surveyBit(6, 0) | surveyBit(5, 1);
  expect(surveysFound(convoy)).toBe(6);
  expect(new Set([ending(0), ending(convoy), ending(convoy | surveyBit(4, 2))]).size).toBe(3);
});
