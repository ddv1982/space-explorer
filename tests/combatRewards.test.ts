import { describe, expect, test } from 'bun:test';
import {
  CLOSE_RANGE_KILL_CHARGE,
  CLOSE_RANGE_KILL_SCORE,
  isCreditedDefeat,
  resolveEnemyDefeatRewards,
} from '../src/systems/combatRewards';

describe('combatRewards', () => {
  test('credits standard combat kills with score, random drops and optional close-range bonus', () => {
    expect(isCreditedDefeat('combat')).toBe(true);
    expect(
      resolveEnemyDefeatRewards({
        baseScore: 250,
        cause: 'combat',
        enemyType: 'fighter',
        closeRangeKill: true,
      })
    ).toEqual({
      credited: true,
      killScore: 250,
      closeRangeBonus: CLOSE_RANGE_KILL_SCORE,
      closeRangeCharge: CLOSE_RANGE_KILL_CHARGE,
      triggersSecondaryBlast: false,
      triggersAceHitStop: false,
      guaranteedDrops: 0,
      allowRandomDrop: true,
    });
  });

  test('denies kill credits, proximity bonuses and secondary blasts on player contact', () => {
    expect(isCreditedDefeat('contact')).toBe(false);
    expect(
      resolveEnemyDefeatRewards({
        baseScore: 400,
        cause: 'contact',
        enemyType: 'bomber',
        closeRangeKill: true,
        guaranteedDrop: true,
        isSalvager: true,
      })
    ).toEqual({
      credited: false,
      killScore: 0,
      closeRangeBonus: 0,
      closeRangeCharge: 0,
      triggersSecondaryBlast: false,
      triggersAceHitStop: true,
      guaranteedDrops: 2,
      allowRandomDrop: false,
    });
  });

  test('triggers secondary blasts only for combat defeats of bombers and gunships', () => {
    expect(
      resolveEnemyDefeatRewards({ baseScore: 300, cause: 'combat', enemyType: 'bomber' }).triggersSecondaryBlast
    ).toBe(true);
    expect(
      resolveEnemyDefeatRewards({ baseScore: 300, cause: 'combat', enemyType: 'gunship' }).triggersSecondaryBlast
    ).toBe(true);
    expect(
      resolveEnemyDefeatRewards({ baseScore: 300, cause: 'contact', enemyType: 'gunship' }).triggersSecondaryBlast
    ).toBe(false);
  });

  test('awards guaranteed ace drops without rolling a duplicate random drop', () => {
    expect(
      resolveEnemyDefeatRewards({
        baseScore: 1000,
        cause: 'combat',
        guaranteedDrop: true,
        isSalvager: false,
      })
    ).toEqual({
      credited: true,
      killScore: 1000,
      closeRangeBonus: 0,
      closeRangeCharge: 0,
      triggersSecondaryBlast: false,
      triggersAceHitStop: true,
      guaranteedDrops: 1,
      allowRandomDrop: false,
    });
  });
});
