import { expect, test } from 'bun:test';
import { CampaignDirector } from '../src/systems/narrative/CampaignDirector';
import {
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
