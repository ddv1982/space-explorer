import { surfaces } from '../src/config/surfaces';
import { earnSector, exploredSectors, mastery } from '../src/config/mastery';
import { lastFlight } from '../src/config/story/memory';
import { advanceToNextLevel } from '../src/systems/expedition/progression';
import { expect, test } from 'bun:test';
import { getLevelConfig, getTotalLevels } from '../src/config/LevelsConfig';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { WeatherFront } from '../src/systems/exploration/weatherFront';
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

test('a ring flight carries its phase into orbit without moving the landing site or sharing the clock', () => {
  const profile = SECTOR_PATHS[1].weather;
  const flight = forecast(profile, 42, 2, true);
  flight.advance(72341);
  const orbit = forecast(profile, 42, 2);
  const landing = orbit.latitude;
  orbit.advance(flight.elapsed);
  expect(orbit.wind).toBe(flight.wind);
  expect(orbit.activity).toBe(flight.activity);
  expect(orbit.latitude).not.toBe(flight.latitude);
  orbit.advance(2000);
  expect(orbit.latitude).toBe(landing);
  expect(flight.elapsed).toBe(72341);
});

test('a repaired front eases locally and the valley shelters the rover without changing the orbital forecast', () => {
  const model = forecast(SECTOR_PATHS[0].weather, 0, 1);
  model.advance(0);
  const local = new WeatherFront(surfaces[0], model);
  local.step(0, 8000, false, false, 1);
  const peak = local.storm;
  local.step(0, 8000, false, true, 1);
  expect(local.storm).toBe(peak);
  for (let i = 0; i < 900; i++) local.step(1 / 60, 8000, false, true, 1);
  expect(local.storm).toBeCloseTo(peak * 0.68, 3);
  for (let i = 0; i < 900; i++) local.step(1 / 60, 8000, true, true, 1);
  expect(local.storm).toBeCloseTo(peak * 0.42, 3);
  local.step(1 / 60, 3650, true, true, 1);
  expect(local.storm).toBe(0);
  expect(local.regional).toBeCloseTo(model.activity * 0.42, 3);
  expect(Math.abs(local.wind)).toBe(0);
  const film = local.wetness;
  expect(film).toBeGreaterThan(0.5);
  local.step(0, 3650, true, true, 0);
  expect(local.wetness).toBe(film);
  local.step(10, 3650, true, true, 0);
  expect(local.wetness).toBeCloseTo(film * Math.exp(-0.75));
  expect(local.lightning).toBe(0);
  expect(model.elapsed).toBe(0);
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
