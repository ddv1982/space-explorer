import { expect, test } from 'bun:test';
import { bankRate, coreRate } from '../src/config/cyclones';
import { eyeHour, ferryShots, plan, turnTimes } from '../scripts/visual/plan';

test('cinematic routes are opt-in, including when running all legacy scopes', () => {
  expect(plan([]).scopes).toEqual(['menu', 'landing', 'surface', 'play', 'combat']);
  expect(plan(['matrix']).scopes).toEqual(['surface']);
  const legacy = plan(['matrix', '--scope', 'all']);
  const review = plan(['cinematic']);
  expect(review.scopes).toEqual(['ferry', 'cyclone', 'crossing']);
  for (const scope of review.scopes) expect(legacy.scopes).not.toContain(scope);
  expect(plan(['cinematic', '--scope', 'ferry'])).toMatchObject({ levels: [1], regions: [0] });
  expect(plan(['cinematic', '--scope', 'cyclone'])).toMatchObject({ levels: [2], regions: [1] });
  expect(plan(['cinematic', '--scope', 'crossing'])).toMatchObject({ levels: [2], regions: [0, 1] });
  expect(() => plan(['cinematic', '--levels', '3'])).toThrow();
  expect(() => plan(['cinematic', '--scope', 'perf'])).toThrow();
});

test('the dashboard shows the reference minutes at a matched ferry pose', () => {
  const matched = ferryShots.slice(0, 4);
  expect(matched.map(([, hour]) => Math.floor(hour * 60))).toEqual([0, 182, 360, 1080]);
  expect(new Set(matched.map(([, , seconds]) => seconds)).size).toBe(1);
  expect(Math.floor(eyeHour * 60)).toBe(751);
});

test('the moving samples span both cyclone rotations without skipping a quadrant', () => {
  for (const storm of [0, 0.5, 1]) {
    const times = turnTimes(storm);
    expect(times[0]).toBe(0);
    const duration = times[times.length - 1] - times[0];
    expect(duration * bankRate(storm)).toBeCloseTo(2 * Math.PI);
    const core = coreRate(storm);
    expect(duration * core).toBeGreaterThan(2 * Math.PI);
    for (let i = 1; i < times.length; i++) {
      expect(times[i]).toBeGreaterThan(times[i - 1]);
      expect((times[i] - times[i - 1]) * core).toBeLessThan(Math.PI / 2);
    }
  }
});
