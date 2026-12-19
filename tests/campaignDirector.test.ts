import { expect, test } from 'bun:test';
import { Frontier } from '../src/systems/exploration/frontier';
import { surfaces } from '../src/config/surfaces';
import { flightLog } from '../src/systems/narrative/flightLog';
import { surveyBit } from '../src/config/expedition';
import { finalReply, returningCrew } from '../src/systems/narrative/consequences';
import { CampaignDirector, reply } from '../src/systems/narrative/CampaignDirector';
import {
  normalizePersistedPlayerState,
  getPlayerState,
  resetPlayerState,
  updatePlayerState,
  setPlayerState,
  getRunSummary,
} from '../src/systems/PlayerState';
import { createSaveSlotRecord } from '../src/systems/SaveSlotStorage';
import { collectContact } from '../src/systems/expedition/rewards';

test('Halcyon repairs once across manual checkpoints, including saves predating the flag', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 14);
  updatePlayerState(registry, { level: 7, currentHp: 2 });
  expect(new CampaignDirector(registry).claimRepair()).toBe(false);
  updatePlayerState(registry, { rescues: 2 });
  const first = new CampaignDirector(registry);
  expect(first.claimRepair()).toBe(true);
  expect(first.claimRepair()).toBe(false);
  for (let i = 0; i < 2; i++) {
    const save = createSaveSlotRecord('slot-1', getPlayerState(registry), getRunSummary(registry));
    setPlayerState(registry, save.playerState);
    expect(new CampaignDirector(registry).claimRepair()).toBe(false);
  }
  resetPlayerState(registry, 17);
  updatePlayerState(registry, { level: 7, rescues: 2 });
  expect(new CampaignDirector(registry).claimRepair()).toBe(true);
});

test('tow and liberation outcomes survive restart without duplicating one-time rewards', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 34);
  updatePlayerState(registry, { level: 12, rescues: 17 });
  const fight = new CampaignDirector(registry);
  expect(fight.escortAvailable).toBe(true);
  expect(fight.resolveDistress(false)).toBe(true);
  expect(new CampaignDirector(registry).escortAvailable).toBe(false);
  updatePlayerState(registry, { level: 13 });
  const next = new CampaignDirector(registry);
  expect(next.escortAvailable).toBe(true);
  expect(next.freeCalf(2)).toBe(true);
  expect(new CampaignDirector(registry).freeCalf(2)).toBe(false);
  const state = getPlayerState(registry);
  expect(collectContact(registry, state, 0)).toBe(350);
  expect(collectContact(registry, getPlayerState(registry), 0)).toBe(0);
  expect(getPlayerState(registry).score).toBe(350);
});

test('the split convoy survives a checkpoint between ships and records either rescue independently', () => {
  const registry = new Map<string, unknown>();
  for (const [meridian, ferry, line] of [
    [true, true, 'rollCall'],
    [true, false, 'emptySeat'],
    [false, true, 'emptySeat'],
    [false, false, 'noReply'],
  ] as const) {
    resetPlayerState(registry, 14);
    updatePlayerState(registry, { level: 6 });
    const flight = new CampaignDirector(registry);
    flight.convoy();
    if (meridian) flight.saveTransport(false);
    const save = createSaveSlotRecord('slot-1', getPlayerState(registry), getRunSummary(registry));
    setPlayerState(registry, save.playerState);
    const resumed = new CampaignDirector(registry);
    expect(resumed.splitConvoy).toBe(true);
    resumed.ferry(ferry);
    resumed.ferry(!ferry);
    expect(resumed.splitConvoy).toBe(false);
    expect(reply(updatePlayerState(registry, { level: 7 }))).toBe(line);
  }
});

test('a spared ace and a previous flight report stay in the campaign', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 14);
  updatePlayerState(registry, { level: 9 });
  const pilot = new CampaignDirector(registry);
  pilot.sparePilot(true);
  pilot.report('edge');
  updatePlayerState(registry, { level: 11 });
  const next = new CampaignDirector(registry);
  expect(next.launchAce()).toBeUndefined();
  expect(next.pattern).toBe('edge');
  expect(finalReply(getPlayerState(registry))).toBe('rematch');
  next.report(undefined);
  expect(getPlayerState(registry).pattern).toBeUndefined();
  updatePlayerState(registry, {
    voyage: { mode: 'daily', leg: 1, seed: 14 },
    pattern: 'rush',
    ferry: 'safe',
    defector: true,
  });
  const daily = getPlayerState(registry);
  expect([daily.korven, daily.ferry, daily.defector, daily.pattern]).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

test('resuming a sector keeps earned clues and crew, without paying twice or inventing a rescue', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 1);
  updatePlayerState(registry, { level: 2, surveys: surveyBit(1, 2), passages: surveyBit(1, 0) });
  expect(new CampaignDirector(registry).saveTransport(false)).toBe(true);
  const saved = createSaveSlotRecord('slot-1', getPlayerState(registry), getRunSummary(registry));
  setPlayerState(registry, saved.playerState);
  expect(new CampaignDirector(registry).saveTransport(false)).toBe(false);
  const state = updatePlayerState(registry, {
    level: 13,
    ferry: 'missing',
    surveys: surveyBit(1, 2) + surveyBit(13, 0),
  });
  const records = flightLog(state);
  expect(records.map((entry) => entry.title)).toEqual([
    'Feeding ground',
    'Lark • missing',
    'Halcyon',
    'Survey launch',
    'Kestrel wake',
  ]);
  expect(records[1]?.detail).toContain('No reply');
  expect(records[4]?.detail).toContain('Veyra');
  expect(records[3]?.detail).toContain('Two engine trails');
});

test('a checkpoint carries rescue outcomes to the right shore after the crew finishes speaking', () => {
  for (const saved of [true, false]) {
    const state = normalizePersistedPlayerState({ runSeed: 42, level: 5, convoys: 16, rescues: saved ? 16 : 0 });
    const shore = new Frontier(surfaces[4], 5, 0, 0, state);
    shore.step(10, 12, 0, 0, false, true);
    expect(shore.kind).toBeUndefined();
    expect(shore.step(4, 12, 0, 0, true, true)).toBe(saved ? 'farFreight' : 'farBerth');
    expect(shore.kind).toBe(saved ? 'arrival' : 'signal');
    const other = new Frontier(surfaces[5], 6, 0, 0, state);
    other.step(4, 12, 0, 0, true, true);
    expect(other.response).toBeUndefined();
  }
});

test('the next convoy hears only crews saved on this flight, including the independent ferry', () => {
  expect(returningCrew({ level: 6 })).toBeUndefined();
  expect(returningCrew({ level: 6, rescues: 2 })).toBe('HALCYON');
  expect(returningCrew({ level: 6, rescues: 18 })).toBe('PEREGRINE');
  expect(returningCrew({ level: 9, rescues: 32 })).toBe('MERIDIAN');
  expect(returningCrew({ level: 9, ferry: 'safe' })).toBe('LARK');
  expect(returningCrew({ level: 14, rescues: 32, ferry: 'safe' })).toBeUndefined();
  expect(returningCrew({ level: 14, rescues: 256 })).toBe('ORISON');
});
