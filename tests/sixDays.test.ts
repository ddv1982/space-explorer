import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { fieldTrip, nextHour, phase } from '../src/systems/exploration/fieldTrip';
import { hiddenPass } from '../src/systems/exploration/pass';
import { cargo, extent, route } from '../src/systems/exploration/survey';
import { Rover } from '../src/systems/exploration/rover';
import { returnFlight } from '../src/systems/narrative/returnFlight';
import { normalizePersistedPlayerState } from '../src/systems/PlayerState';

test('each field route is reachable with starter equipment and manual time, including the return pass', () => {
  for (const [i, world] of surfaces.entries()) {
    const points = route(i + 1);
    const trail = fieldTrip(world, points[5], false);
    const rover = new Rover(world, cargo([]));
    let hour = 12;
    for (const [stage, [, action]] of trail.plan.steps.entries()) {
      expect(trail.observe(rover, hour)).toBe('retry');
      const start = trail.x;
      rover.relocate(start);
      if (action === 'climb' || action === 'descend' || action === 'boost' || action === 'glide') {
        const lift = action === 'climb' ? 1 : action === 'descend' ? -1 : 0;
        for (let j = 0; j < 35; j++)
          rover.step(1 / 60, { drive: lift ? 0 : 1, brake: false, boost: action === 'boost', lift });
      }
      let outcome = trail.observe(rover, hour);
      for (let n = 0; n < 3 && outcome === 'retry'; n++) {
        hour = nextHour(hour);
        outcome = trail.observe(rover, hour);
      }
      expect(outcome).toBe(stage === trail.plan.steps.length - 1 ? 'restored' : 'next');
    }
    expect(trail.progress).toBe(1);
    expect(fieldTrip(world, points[5], true).observe(rover, hour)).toBe('retry');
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
