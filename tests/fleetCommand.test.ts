import { test, expect } from 'bun:test';
import { getShipHull, isShipHullUnlocked, SHIP_HULL_IDS, setSelectedShipHull } from '../src/config/shipHulls';
import { shipyardFor } from '../src/config/shipyardSprites';
import {
  getPlayerState,
  resetPlayerState,
  updatePlayerState,
  noteRunDifficulty,
  normalizePersistedPlayerState,
} from '../src/systems/PlayerState';
import { finishRun } from '../src/systems/expedition/records';
import { finishCrossing, advanceToNextLevel } from '../src/systems/expedition/progression';
import { earnSector, mastery, paintHull } from '../src/config/mastery';
import { SignatureMeter } from '../src/systems/SignatureMeter';
import { tuneSector } from '../src/config/pressure';
import { LEVELS } from '../src/config/levels/registry';

test('shipyard keeps the shared interceptor and only the flying alternate', () => {
  for (const id of SHIP_HULL_IDS) {
    const sheets = shipyardFor(null, id);
    expect(sheets.some((s) => s.key === 'helper-ship')).toBe(true);
    for (const other of SHIP_HULL_IDS)
      expect(sheets.some((s) => s.key === getShipHull(other).textureKey)).toBe(other === id || other === 'vanguard');
  }
});

test('hull unlocks require campaign events, mastery counts unique sectors and refit choices survive saves', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 41);
  expect(setSelectedShipHull('falcon')).toBe(false);
  for (const level of [1, 1, 2]) {
    finishCrossing(registry, updatePlayerState(registry, { level }));
  }
  expect(mastery('vanguard').count).toBe(2);
  paintHull('vanguard', 1);
  expect(mastery('vanguard').paint).toBe(0);
  const third = updatePlayerState(registry, { level: 3 });
  expect(isShipHullUnlocked('falcon')).toBe(false);
  finishCrossing(registry, third);
  paintHull('vanguard', 1);
  expect(mastery('vanguard')).toEqual({ count: 3, paint: 1 });
  expect(setSelectedShipHull('falcon')).toBe(true);
  updatePlayerState(registry, { hull: 'falcon', discipline: 'guard' });
  const next = advanceToNextLevel(registry);
  expect(normalizePersistedPlayerState(JSON.parse(JSON.stringify(next)))).toMatchObject({
    level: 4,
    hull: 'falcon',
    discipline: 'guard',
    currentHp: 4,
    currentShields: 1,
  });
  finishCrossing(registry, updatePlayerState(registry, { level: 9 }));
  expect(isShipHullUnlocked('tempest')).toBe(true);
  noteRunDifficulty(registry, 'normal');
  finishRun(noteRunDifficulty(registry, 'nightmare'), 100, true);
  expect(isShipHullUnlocked('leviathan')).toBe(true);
  expect(isShipHullUnlocked('eclipse')).toBe(false);
  resetPlayerState(registry, 42);
  finishRun(noteRunDifficulty(registry, 'nightmare'), 200, true);
  expect(isShipHullUnlocked('eclipse')).toBe(true);
  expect(getPlayerState(registry).discipline).toBeUndefined();
});

test('Commander and Legend use distinct sectors on the selected hull', () => {
  for (let i = 1; i <= 9; i++) earnSector('bastion', i);
  earnSector('bastion', 9);
  paintHull('bastion', 0, true);
  expect(mastery('bastion').variant).toBeUndefined();
  earnSector('bastion', 10);
  paintHull('bastion', 0, true);
  paintHull('bastion', 5);
  expect(mastery('bastion')).toEqual({ count: 10, paint: 0, variant: true });
  for (let i = 11; i <= 14; i++) earnSector('bastion', i);
  paintHull('bastion', 5);
  expect(mastery('bastion')).toEqual({ count: 14, paint: 5, variant: true });
});

test('checkpoints reject unearned and mismatched parts and keep challenge flights stock', () => {
  const data = {
    upgrades: { damage: 4, hp: 3, shield: 3 },
    branches: { hp: 'armor', damage: 'burst', shield: 'reflect' },
  };
  expect(normalizePersistedPlayerState(data).branches).toEqual({ shield: 'reflect' });
  for (const mode of ['daily', 'frontier'])
    expect(normalizePersistedPlayerState({ ...data, voyage: { mode, leg: 1, seed: 77 } }).branches).toBeUndefined();
});

test('difficulty changes leave authored formations and earlier runs untouched', () => {
  const base = LEVELS[5];
  const snapshot = JSON.stringify(base);
  const harder = tuneSector(base, 6, 'nightmare');
  const pilot = tuneSector(base, 6, 'normal');
  expect(JSON.stringify(base)).toBe(snapshot);
  expect(tuneSector(base, 6, 'low')).toBe(base);
  expect(harder.boss!.phases[2].attacks[0].cooldownMs).toBeLessThan(pilot.boss!.phases[2].attacks[0].cooldownMs);
  expect(harder.boss!.phases[2].attacks[0].volley[0]).toEqual(base.boss!.phases[2].attacks[0].volley[0]);
});

test('signature cannot be triggered twice or recharged during the active effect', () => {
  const meter = new SignatureMeter();
  expect(meter.trigger(5000)).toBe(true);
  meter.gain(1);
  meter.advance(4900);
  expect(meter.trigger(5000)).toBe(false);
  meter.advance(100);
  expect(meter.charge).toBe(0);
  meter.efficiency = 1.3;
  meter.advance(22000);
  expect(meter.charge).toBeCloseTo(0.65);
  meter.gain(0.35);
  expect(meter.trigger(5000)).toBe(true);
});
