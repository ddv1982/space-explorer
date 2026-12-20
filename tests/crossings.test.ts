import { resolution } from '../src/systems/narrative/consequences';
import { advanceToNextLevel } from '../src/systems/expedition/progression';
import { surveyBit } from '../src/config/expedition';
import { expect, test } from 'bun:test';
import { CROSSINGS } from '../src/config/crossings';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { story } from '../src/config/story/catalog';
import { surfaces } from '../src/config/surfaces';
import { regions } from '../src/config/regions';
import { forecast } from '../src/systems/weather/forecast';
import { landingTargets } from '../src/scenes/shared/landingSites';
import { crossingPlan, FLIGHT_SECONDS } from '../src/systems/flight/passage';
import { getTotalLevels } from '../src/config/LevelsConfig';
import { getPlayerState, getRunSummary, resetPlayerState, setPlayerState } from '../src/systems/PlayerState';
import { createSaveSlotRecord, AUTOSAVE_SLOT_ID } from '../src/systems/SaveSlotStorage';

test('orbit names match all 42 landing corridors and each pin fits the smallest globe', () => {
  expect(story.crossing.sites).toHaveLength(getTotalLevels());
  for (const [i, world] of surfaces.entries()) {
    expect(story.crossing.sites[i]).toEqual(regions[world.event].slice(0, 3));
    for (const seed of [1, 72, 0xffffffff]) {
      const points = landingTargets(forecast(SECTOR_PATHS[i].weather, seed, i + 1));
      for (const [n, [x, y]] of points.entries()) {
        expect(Math.hypot(x - 0.5, y - 0.5)).toBeLessThan(0.5);
        for (const [u, v] of points.slice(n + 1))
          expect(Math.max(Math.abs(x - u), Math.abs(y - v)) * 169).toBeGreaterThan(44);
      }
    }
  }
});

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
test('the final two contacts cannot override earlier choices or substitute for an earlier fold', () => {
  const last = surveyBit(14, 0) + surveyBit(14, 1) + surveyBit(14, 2);
  const family = { freed: 5, rescues: 2, korven: 'ally' as const };
  for (const passages of [0, last]) {
    expect(resolution({ passages }).id).toBe('home');
    expect(resolution({ ...family, passages }).id).toBe('signal');
    expect(resolution({ ...family, passages: passages + surveyBit(12, 2) }).id).toBe('dawn');
  }
});
test('repairs across three worlds can support the watch with or without a fold', () => {
  const fieldwork = { claims: [4, 32, 36] };
  expect(resolution({ fieldwork }).id).toBe('guardian');
  expect(resolution({ fieldwork: { claims: [36, 36] } }).id).toBe('home');
  const rescued = { fieldwork, freed: 3, truce: true };
  expect(resolution(rescued).id).toBe('signal');
  expect(resolution({ ...rescued, ferry: 'safe' }).id).toBe('dawn');
});
