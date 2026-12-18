import { advanceToNextLevel } from '../src/systems/expedition/progression';
import { describe, expect, mock, test } from 'bun:test';
import { getTotalLevels } from '../src/config/LevelsConfig';
import {
  refitOptions,
  evaluateUpgrades,
  getUpgradeProgressionLimit,
  type PlayerUpgradeLevels,
} from '../src/config/UpgradesConfig';

mock.module('phaser', () => ({ default: {} }));
const { getPlayerState, setPlayerState } = await import('../src/systems/PlayerState');

const stock: PlayerUpgradeLevels = { hp: 0, damage: 0, fireRate: 0, shield: 0, turrets: 0 };

/** Buy every affordable tier, including prerequisites, as a high-scoring player can. */
function buyAvailable(clearedSector: number, high = false): PlayerUpgradeLevels {
  const upgrades = { ...stock };
  for (;;) {
    const next = evaluateUpgrades(clearedSector, Number.MAX_SAFE_INTEGER, upgrades, high ? 'high' : 'normal').find(
      (entry) => entry.canPurchase
    );
    if (!next) return upgrades;
    upgrades[next.upgrade.key] += 1;
  }
}

describe('defensive campaign pacing', () => {
  test('large scores cannot bypass defensive tier gates or inflate sector recovery', () => {
    for (const [clearedSector, hp, shields] of [
      [1, 6, 0],
      [3, 7, 1],
      [5, 8, 1],
      [7, 9, 2],
      [9, 10, 3],
    ]) {
      const values = new Map<string, unknown>();
      const registry = {
        get: (key: string) => values.get(key),
        set: (key: string, value: unknown) => values.set(key, value),
      };
      setPlayerState(registry, {
        ...getPlayerState(registry),
        level: clearedSector,
        score: 1_000_000,
        currentHp: 1,
        currentShields: 0,
        upgrades: buyAvailable(clearedSector),
      });
      advanceToNextLevel(registry);
      expect(getPlayerState(registry)).toMatchObject({
        level: clearedSector + 1,
        currentHp: hp,
        currentShields: shields,
      });
    }
  });

  test('the preview and boss harness use the same caps as actual purchases on every difficulty', () => {
    for (const high of [false, true])
      for (let cleared = 0; cleared < getTotalLevels(); cleared++) {
        const ship = buyAvailable(cleared, high);
        for (const { upgrade } of evaluateUpgrades(cleared, 0, stock, high ? 'high' : 'normal')) {
          expect(ship[upgrade.key]).toBe(getUpgradeProgressionLimit(upgrade, cleared, high));
          expect(upgrade.standard.length).toBe(upgrade.high.length);
        }
      }
  });

  test('Hard offers a new tier at every refit, even after the original ten sectors', () => {
    let count = 0;
    for (let sector = 1; sector <= 13; sector++) {
      const ship = buyAvailable(sector, true);
      const total = Object.values(ship).reduce((a, b) => a + b, 0);
      expect(total).toBeGreaterThan(count);
      count = total;
    }
    expect(buyAvailable(10, true)).toEqual({ hp: 4, damage: 4, fireRate: 3, shield: 2, turrets: 2 });
    expect(buyAvailable(13, true)).toEqual(buyAvailable(9));
    const offers = evaluateUpgrades(1, 500, stock, 'high');
    expect(offers.filter((o) => o.canPurchase).map((o) => o.upgrade.key)).toEqual(['hp']);
  });

  test('a capped system charges once and its free swaps survive a checkpoint', () => {
    const upgrades = buyAvailable(13, true);
    const hull = (credits: number) => refitOptions(13, credits, upgrades, 'elite').find((o) => o.upgrade.key === 'hp')!;
    const cost = hull(0).cost;
    expect(hull(cost - 1).canPurchase).toBe(false);
    expect(hull(cost).canPurchase).toBe(true);
    const registry = new Map<string, unknown>();
    setPlayerState(registry, { ...getPlayerState(registry), level: 13, upgrades, branches: { hp: 'armor' } });
    const next = advanceToNextLevel(registry);
    expect(next.currentHp).toBe(12);
    expect(refitOptions(13, 0, upgrades, 'elite', next.branches).find((o) => o.upgrade.key === 'hp')).toMatchObject({
      canPurchase: true,
      cost: 0,
      branch: { selected: 'armor' },
    });
  });

  test('the first hull upgrade remains affordable after the opening sector', () => {
    const hull = evaluateUpgrades(1, 500, stock).find((entry) => entry.upgrade.key === 'hp');
    expect(hull?.canPurchase).toBe(true);
    expect(hull?.cost).toBe(500);
  });
});
