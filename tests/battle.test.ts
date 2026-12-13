import { test, expect } from 'bun:test';
import { chooseMission, lane, wings, rosterFor } from '../src/systems/battle/tactics';

const pass = { level: 6, pass: 1, alert: true, wind: 0.25, chain: 0, crowded: false, hurt: false };

test('a report changes the next contact, unless the pilot needs relief', () => {
  expect(chooseMission(pass)).toBe('intercept');
  expect(chooseMission({ ...pass, alert: false })).toBe('courier');
  expect(chooseMission({ ...pass, hurt: true })).toBe('courier');
  expect(chooseMission({ ...pass, crowded: true })).toBeNull();
});

test('each wing has one commander and leaves space on a narrow phone during a reversal', () => {
  const escorts = Array.from({ length: 10 }, (_, i) => rosterFor('escort', i + 1));
  for (const wing of [...Object.values(wings), ...escorts]) {
    expect(wing.filter((o) => o.role === 'lead')).toEqual([wing[0]]);
    for (const member of wing)
      for (const side of [-1, 1]) {
        const goal = lane({ ...member, side }, 320, side < 0 ? 0 : 320, 800 * side, 310, 4000);
        expect(goal).toBeGreaterThanOrEqual(34);
        expect(goal).toBeLessThanOrEqual(286);
      }
  }
});
