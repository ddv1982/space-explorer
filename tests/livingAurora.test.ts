import { expect, test } from 'bun:test';
import { Visitor } from '../src/systems/exploration/visitor';
import { wonderStage } from './helpers/wonderStage';

const { wonder } = await import('../src/scenes/surface/wonders/shoal');

test('the first world does not let a new pilot wait long', () => {
  // The journal is shared with the other tests, so this lands on a world that none of them visits.
  const visitor = new Visitor(13, wonder.tempo, () => 0.5);
  const waited = () => {
    let seconds = 0;
    for (; !visitor.kind && seconds < 90; seconds += 1 / 30) visitor.step(1 / 30, 12, 0, true);
    return seconds;
  };
  expect(Math.abs(waited() - 10)).toBeLessThan(0.2);
  expect(visitor.kind as string | undefined).toBe('ripple');
  while (visitor.kind) visitor.step(1 / 30, 12, 0, true);
  // The shorter pause, with half of its spread.
  expect(Math.abs(waited() - 31)).toBeLessThan(0.2);
  expect(visitor.kind as string | undefined).toBe('gaze');
});

test('its light is a number in Still too, with and without the swallow', () => {
  const { show } = wonderStage(wonder, 1);
  expect(show(undefined, 0, 0).aura.power).toBe(0);
  for (const kind of ['ripple', 'gaze', 'descent', 'greeting'] as const)
    for (const age of [0, 6, 12]) {
      const { power, x } = show(kind, age, 0).aura;
      expect(Number.isFinite(power + x)).toBe(true);
    }
});

test('a reflection lights nothing, and its light never jumps across the road', () => {
  const { show } = wonderStage(wonder, 1);
  for (let age = 0; age < 11; age += 0.5) expect(show('ripple', age, 100 + age).aura.power).toBe(0);
  let last = NaN;
  for (let age = 0; age < 27; age += 1 / 30) {
    const { x } = show('descent', age, 100 + age).aura;
    if (age) expect(Math.abs(x - last)).toBeLessThan(0.02);
    last = x;
  }
});

test('the second sign hangs beside the great gate and below the buttons', () => {
  const { show, sight } = wonderStage(wonder, 1);
  sight.share = [0, 0, 1];
  const gate = (0.5 - sight.view[2]) / sight.view[0];
  const { aura } = show('gaze', 14, 100);
  expect(Math.abs(aura.x - gate)).toBeGreaterThan(0.2);
});
