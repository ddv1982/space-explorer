import { expect, test } from 'bun:test';
import { findNextPurchasableAfter } from '../src/scenes/planetIntermission/navigation';

test('a capped card hands focus to the next available upgrade, if any', () => {
  expect(findNextPurchasableAfter([false, true, false, true], 1)).toBe(3);
  expect(findNextPurchasableAfter([true, false, false, false], 3)).toBe(0);
  expect(findNextPurchasableAfter([false, false], 0)).toBe(-1);
});
