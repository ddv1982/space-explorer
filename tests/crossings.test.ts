import { resolution } from '../src/systems/narrative/consequences';
import { advanceToNextLevel } from '../src/systems/expedition/progression';
import { surveyBit } from '../src/config/expedition';
import { expect, test } from 'bun:test';
import { CROSSINGS } from '../src/config/crossings';
import { crossingPlan, FLIGHT_SECONDS } from '../src/systems/flight/passage';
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
    truce: true,
  });
  advanceToNextLevel(registry);
  const save = createSaveSlotRecord(AUTOSAVE_SLOT_ID, getPlayerState(registry), getRunSummary(registry));
  expect(save.playerState).toMatchObject({
    level: 13,
    passages,
    surveys: original + 2 ** 41,
    freed: 5,
    truce: true,
    rescues: 4096,
    currentShields: 1,
  });
  advanceToNextLevel(registry);
  expect(getPlayerState(registry).currentShields).toBe(0);
});
test('final decisions retain high bits and only bridge both skies with a fold, allies and a family', () => {
  const cut = surveyBit(14, 0),
    watch = surveyBit(14, 1),
    fold = surveyBit(12, 2);
  expect(resolution({ passages: fold }).id).toBe('home');
  expect(resolution({ passages: fold + cut }).id).toBe('signal');
  expect(resolution({ passages: watch }).id).toBe('guardian');
  const history = { rescues: 1, truce: true, freed: 5, passages: cut + watch + fold };
  expect(resolution(history).id).toBe('dawn');
  expect(resolution({ ...history, truce: false, rescues: 3 }).id).toBe('dawn');
  for (const change of [{ freed: 4 }, { truce: false }, { passages: cut + watch }])
    expect(resolution({ ...history, ...change }).id).toBe('guardian');
});
