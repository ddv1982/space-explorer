import { describe, expect, test } from 'bun:test';
import { resolveDevLevelJump } from '../src/scenes/menuScene/devLevelJump';
import { getTotalLevels } from '../src/config/LevelsConfig';

describe('resolveDevLevelJump', () => {
  test('returns null without a startLevel param', () => {
    expect(resolveDevLevelJump('')).toBeNull();
    expect(resolveDevLevelJump('?browserHarness=1')).toBeNull();
  });

  test('returns null for a non-numeric startLevel', () => {
    expect(resolveDevLevelJump('?startLevel=abc')).toBeNull();
  });

  test('clamps the target level into the campaign range', () => {
    expect(resolveDevLevelJump('?startLevel=0')?.level).toBe(1);
    expect(resolveDevLevelJump('?startLevel=-4')?.level).toBe(1);
    expect(resolveDevLevelJump('?startLevel=99')?.level).toBe(getTotalLevels());
    expect(resolveDevLevelJump('?startLevel=9')?.level).toBe(9);
  });

  test('defaults to the progression-legal max loadout for the target level', () => {
    expect(resolveDevLevelJump('?startLevel=9')?.upgrades).toEqual({
      hp: 5,
      damage: 4,
      fireRate: 4,
      shield: 2,
      turrets: 2,
    });
    expect(resolveDevLevelJump('?startLevel=2')?.upgrades).toEqual({
      hp: 1,
      damage: 1,
      fireRate: 0,
      shield: 0,
      turrets: 0,
    });
  });

  test('supports a fresh-ship loadout', () => {
    expect(resolveDevLevelJump('?startLevel=9&upgrades=0')?.upgrades).toEqual({
      hp: 0,
      damage: 0,
      fireRate: 0,
      shield: 0,
      turrets: 0,
    });
    expect(resolveDevLevelJump('?startLevel=9&upgrades=fresh')?.upgrades.hp).toBe(0);
  });

  test('parses explicit loadouts and clamps them to upgrade max levels', () => {
    expect(resolveDevLevelJump('?startLevel=9&upgrades=2,9,1,1')?.upgrades).toEqual({
      hp: 2,
      damage: 4,
      fireRate: 1,
      shield: 1,
      turrets: 0,
    });
  });

  test('accepts an optional fifth turret value and clamps it to the turret max', () => {
    expect(resolveDevLevelJump('?startLevel=9&upgrades=2,9,1,1,7')?.upgrades).toEqual({
      hp: 2,
      damage: 4,
      fireRate: 1,
      shield: 1,
      turrets: 2,
    });
    expect(resolveDevLevelJump('?startLevel=9&upgrades=3,3,3,2,1')?.upgrades.turrets).toBe(1);
  });

  test('falls back to the default loadout for malformed upgrade lists', () => {
    expect(resolveDevLevelJump('?startLevel=9&upgrades=1,2')?.upgrades).toEqual({
      hp: 5,
      damage: 4,
      fireRate: 4,
      shield: 2,
      turrets: 2,
    });
  });

  test('fits specialisations only on maxed upgrades', () => {
    const jump = (query: string) => resolveDevLevelJump('?startLevel=9&' + query)?.branches;
    expect(jump('upgrades=5,4,4,3&refits=regen,blast,,reflect')).toEqual({
      hp: 'regen',
      damage: 'blast',
      shield: 'reflect',
    });
    expect(jump('upgrades=2,4,4,2&refits=regen,pierce')).toEqual({ damage: 'pierce' });
    expect(jump('refits=nonsense')).toBeUndefined();
  });
});
