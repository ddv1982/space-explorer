import { earnSector, exploredSectors, mastery } from '../src/config/mastery';
import { lastFlight } from '../src/config/story/memory';
import { advanceToNextLevel } from '../src/systems/expedition/progression';
import { expect, test } from 'bun:test';
import { getLevelConfig, getTotalLevels } from '../src/config/LevelsConfig';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { forecast } from '../src/systems/weather/forecast';
import { dailyStart, utcDay, departure } from '../src/systems/expedition/modes';
import { expeditionLevel } from '../src/systems/expedition/encounters';
import { expeditionBest } from '../src/systems/expedition/records';
import { finishCrossing } from '../src/systems/expedition/progression';
import { getPlayerState, resetPlayerState, updatePlayerState } from '../src/systems/PlayerState';

test('daily retry keeps its UTC route, ends after three bosses and separates records', () => {
  const day = utcDay(new Date('2026-12-14T00:01:00+02:00'));
  expect(day).toBe(20261213);
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, day);
  let s = updatePlayerState(registry, departure('daily', day));
  for (let step = 0; step < 3; step++) {
    expect(s.level).toBe(dailyStart(day) + step);
    expect(getLevelConfig(s.level).boss).not.toBeNull();
    expect(finishCrossing(registry, s)).toBe(step === 2 ? 'Victory' : 'Game');
    s = getPlayerState(registry);
  }
  const v = s.voyage!;
  expect(expeditionBest(v, 9100, 'high').isNewBest).toBe(true);
  expect(expeditionBest(v, 100, 'high').best).toBe(9100);
  expect(expeditionBest(v, 0, 'low').best).toBe(0);
  expect(expeditionBest({ ...v, seed: day + 1 }, 0, 'high').best).toBe(0);
});

test('frontier continues past the final boss with a fresh sky and the same retry seed', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 451);
  const final = updatePlayerState(registry, {
    ...departure('frontier', 451),
    level: getTotalLevels(),
    score: 9000,
    passages: 333,
    surveys: 25,
    currentShields: 5,
  });
  expect(finishCrossing(registry, final)).toBe('Game');
  const next = getPlayerState(registry);
  expect(next.level).toBe(3);
  expect(next.runSeed).not.toBe(451);
  expect(next.voyage?.seed).toBe(451);
  expect(next.passages ?? 0).toBe(0);
  expect(next.currentShields).toBe(5);
  expect(next.score).toBe(9000);
});

test('New Game+ cannot mutate ordinary encounters and Hot Launch expires at the next refit', () => {
  const registry = new Map<string, unknown>();
  const state = updatePlayerState(registry, { ...departure('plus', 17), level: 3, hotLaunch: true });
  const base = getLevelConfig(3);
  const old = JSON.stringify(base);
  const alternate = expeditionLevel(base, state.voyage);
  expect(alternate.boss!.phases[1].attacks[0].volley).toHaveLength(2);
  expect(JSON.stringify(base)).toBe(old);
  advanceToNextLevel(registry);
  expect(getPlayerState(registry).hotLaunch).toBeUndefined();
  expect(getPlayerState(registry).voyage?.mode).toBe('plus');
});

test('planet weather uses elapsed time, holds during pause and repeats on retry', () => {
  const profile = SECTOR_PATHS[1].weather;
  const a = forecast(profile, 45, 2),
    b = forecast(profile, 45, 2);
  for (let i = 0; i < 60; i++) a.advance(1000 / 60);
  b.advance(1000);
  expect(a.turn).toBeCloseTo(b.turn, 9);
  expect(a.wind).toBeCloseTo(b.wind, 9);
  expect(a.cellX).toBeCloseTo(b.cellX, 9);
  const emission = a.glow,
    angle = a.angle;
  a.advance(0);
  expect(a.glow).toBe(emission);
  expect(a.angle).toBe(angle);
  for (const [i, sector] of SECTOR_PATHS.entries()) {
    const weather = forecast(sector.weather, 45, i + 1);
    weather.advance(0);
    const { wind, activity } = weather;
    weather.advance(4800);
    expect(weather.wind).toBeGreaterThan(wind);
    expect(weather.activity).not.toEqual(activity);
  }
});

test('reopening the Atlas and starting New Game+ keep progress when storage fills up', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const localStorage = {
    getItem: (key: string) =>
      key.endsWith('lastFlight.v1') ? JSON.stringify({ ending: 'signal', korven: false }) : null,
    setItem() {
      throw new Error('quota');
    },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } });
  try {
    earnSector('vanguard', 5);
    exploredSectors();
    expect(exploredSectors() & 16).toBe(16);
    expect(mastery('vanguard').count).toBeGreaterThan(0);
    const memory = { ending: 'home', korven: true } as const;
    lastFlight.set(memory);
    expect(departure('plus', 17).voyage?.memory).toEqual(memory);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'window', descriptor);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
