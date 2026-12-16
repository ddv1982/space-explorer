import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { fieldTrip, nextHour, phase } from '../src/systems/exploration/fieldTrip';
import { hiddenPass } from '../src/systems/exploration/pass';
import { extent, route } from '../src/systems/exploration/survey';
import { returnFlight } from '../src/systems/narrative/returnFlight';
import { normalizePersistedPlayerState } from '../src/systems/PlayerState';

test('weather fronts open once from either direction and a hidden pass always leads back', () => {
  for (const [i, world] of surfaces.entries()) {
    const points = route(i + 1);
    for (const direction of [-1, 1]) {
      const front = fieldTrip(world, points[5], false);
      expect(front.approach(front.x + 700 * direction)).toBe(false);
      expect(front.progress).toBe(0);
      expect(front.approach(front.x + 375 * direction)).toBe(false);
      expect(front.progress).toBe(0.5);
      expect(front.approach(front.x + 150 * direction)).toBe(true);
      expect(front.approach(front.x)).toBe(false);
      expect(fieldTrip(world, points[5], true).approach(front.x)).toBe(false);
    }
    const pass = hiddenPass(points[5], points);
    const back = hiddenPass(pass.destination, points);
    expect(Math.abs(points[6] - pass.destination)).toBeLessThan(155);
    expect(back.destination).toBe(points[5]);
    for (const link of [pass, back]) {
      const exit = link.mouth + link.remaining(link.mouth) * link.direction;
      expect(link.remaining(exit)).toBe(0);
      expect(exit).toBeLessThan(extent);
      expect(exit).toBeGreaterThan(-3000);
    }
  }
  expect([0, 6, 12, 18].map((t) => phase(nextHour(t)))).toEqual([0, 1, 2, 3]);
});

test('the roll call never puts words in a missing crew’s mouth, including on an old checkpoint', () => {
  const state = normalizePersistedPlayerState(null);
  const old = returnFlight(state);
  expect(old.opening).toBe('leadHome');
  const lone = returnFlight({ ...state, ferry: 'safe' });
  expect(lone.opening).toBe('counted');
  expect(lone.meridian).toBe(false);
  const saved = returnFlight({ ...state, ferry: 'safe', rescues: 32, korven: 'ally', freed: 5, veyra: 'towed' });
  expect(saved.opening).toBe('guided');
  expect(saved.voices).toEqual(['echo', 'pilot', 'meridian', 'veyra', 'korven', 'elara']);
  const gap = returnFlight({ ...state, ferry: 'missing', rescues: 32 });
  expect(gap.opening).toBe('heldOpen');
  expect(gap.voices).toEqual(['echo', 'meridian']);
  expect(gap.count).toBeLessThan(saved.count);
  const restored = returnFlight({ ...state, fieldwork: { claims: [36] } });
  expect(restored.count).toBe(returnFlight({ ...state, fieldwork: { claims: [32] } }).count);
  expect(restored.count).toBeGreaterThan(old.count);
});
