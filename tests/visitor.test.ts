import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { visitors } from '@/config/atlas';
import { known, Visitor } from '@/systems/exploration/visitor';

const dt = 1 / 30;
const tempo = { ripple: 11, gaze: 28, descent: 34, greeting: 15, met: 24 };
const overhead = tempo.met;
type Scene = { hour?: number; speed?: number; open?: boolean; sheltered?: boolean };
function run(visitor: Visitor, seconds: number, { hour = 19, speed = 0, open = true, sheltered }: Scene = {}) {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += dt) {
    const before = visitor.kind;
    visitor.step(dt, hour, speed, open, sheltered);
    if (visitor.kind && visitor.kind !== before) seen.push(visitor.kind);
  }
  return seen;
}
// The journal outlives a visit, so every test lands on a world of its own.
const mask = (level: number) => visitors.read()[level - 1];

test('the aurora introduces itself in three steps, and the first meeting is remembered', () => {
  const visitor = new Visitor(1, tempo, () => 0.5);
  expect(run(visitor, 20)).toEqual([]);
  expect(run(visitor, 220)).toEqual(['ripple', 'gaze', 'descent']);
  expect(mask(1)).toBe(known.ripple | known.gaze | known.descent);
  // One meeting per visit is enough.
  expect(run(visitor, 300)).toEqual([]);
  const again = new Visitor(1, tempo, () => 0.5);
  expect(again.met).toBe(true);
  expect(run(again, 300)).toEqual(['greeting']);
  expect(run(new Visitor(1, tempo, () => 0.9), 300)).toEqual([]);
});

test('it takes an interest in pilots who stop, and comes to those who never do', () => {
  const visitor = new Visitor(2, tempo, () => 0.5);
  run(visitor, 40, { speed: 200 });
  expect(mask(2)).toBe(known.ripple);
  expect(run(visitor, 60, { speed: 200 })).toEqual([]);
  expect(run(visitor, 4, { speed: 0 })).toEqual(['gaze']);
  visitors.add(6, known.ripple);
  const driver = new Visitor(6, tempo, () => 0.5);
  expect(run(driver, 110, { speed: 200 })).toEqual(['gaze']);
});

test('the descent waits for a low sun and never shares the sky', () => {
  visitors.add(3, known.ripple | known.gaze);
  const visitor = new Visitor(3, tempo, () => 0.5);
  expect(run(visitor, 60, { hour: 12 })).toEqual([]);
  expect(run(visitor, 60, { open: false })).toEqual([]);
  expect(run(visitor, 1)).toEqual(['descent']);
  run(visitor, 10);
  expect(visitor.hush).toBeGreaterThan(0.9);
});

test('driving into the grotto ends a descent softly, and a missed one comes back', () => {
  visitors.add(4, known.ripple | known.gaze);
  const visitor = new Visitor(4, tempo, () => 0.5);
  run(visitor, 40);
  expect(visitor.kind).toBe('descent');
  let before = visitor.presence;
  for (let t = 0; t < 3 && visitor.active; t += dt) {
    visitor.step(dt, 19, 200, true, true);
    expect(before - visitor.presence).toBeLessThan(0.05);
    before = visitor.presence;
  }
  expect(visitor.active).toBe(false);
  expect(mask(4) & known.descent).toBe(0);
  expect(run(visitor, 60)).toEqual(['descent']);
  run(visitor, overhead);
  expect(mask(4) & known.descent).toBe(known.descent);
});

test('turning away just before the pass does not count as a meeting', () => {
  visitors.add(7, known.ripple | known.gaze);
  const visitor = new Visitor(7, tempo, () => 0.5);
  while (visitor.kind !== 'descent' || visitor.age < overhead - 0.8) visitor.step(dt, 19, 200, true);
  while (visitor.active) visitor.step(dt, 19, 200, true, true);
  expect(mask(7)).toBe(known.ripple | known.gaze);
  // Nothing begins under a roof, however long the pilot stays.
  expect(run(visitor, 120, { sheltered: true })).toEqual([]);
  expect(run(visitor, 1)).toEqual(['descent']);
});

test('a pilot who keeps the sky still meets it by patience, at any hour', () => {
  const visitor = new Visitor(8, tempo, () => 0.5);
  expect(run(visitor, 300, { hour: 11 })).toEqual(['ripple', 'gaze', 'descent']);
  // A clock that runs through the day has to wait for the evening.
  visitors.add(9, known.ripple | known.gaze);
  const moving = new Visitor(9, tempo, () => 0.5);
  for (let t = 0; t < 120; t += dt) moving.step(dt, 7 + t / 15, 0, true);
  expect(moving.active).toBe(false);
});

test('a meeting in another tab is not introduced again', () => {
  const visitor = new Visitor(10, tempo, () => 0.5);
  visitors.add(10, 7);
  expect(run(visitor, 200)).toEqual([]);
  expect(visitor.met).toBe(true);
});

test('it waits for a flight that is already on its way', () => {
  visitors.add(11, known.ripple | known.gaze);
  const visitor = new Visitor(11, tempo, () => 0.5);
  visitor.held = true;
  expect(run(visitor, 60)).toEqual([]);
  visitor.held = false;
  expect(run(visitor, 1)).toEqual(['descent']);
});

test('a show or the way home lets it dissolve without counting as a meeting', () => {
  visitors.add(12, known.ripple | known.gaze);
  const visitor = new Visitor(12, tempo, () => 0.5);
  while (visitor.kind !== 'descent' || visitor.age < overhead - 0.5) visitor.step(dt, 19, 0, true);
  visitor.part(dt);
  expect(visitor.presence).toBeGreaterThan(0.9);
  for (let t = 0; t < 2; t += dt) visitor.part(dt);
  expect(visitor.active).toBe(false);
  expect(mask(12)).toBe(known.ripple | known.gaze);
});

test('nothing in the game explains it', () => {
  const wonders = readdirSync('src/scenes/surface/wonders').map((file) => 'src/scenes/surface/wonders/' + file);
  expect(wonders.length).toBeGreaterThan(5);
  for (const file of ['src/systems/exploration/visitor.ts', ...wonders])
    expect(readFileSync(file, 'utf8')).not.toMatch(/messages|note\(|announce/);
});

test('the first world does not let a new pilot wait long', () => {
  const visitor = new Visitor(13, { ...tempo, waits: [10, 24] }, () => 0.5);
  expect(run(visitor, 9, { hour: 12 })).toEqual([]);
  expect(run(visitor, 2, { hour: 12 })).toEqual(['ripple']);
  // Eleven seconds of light, then the shorter pause.
  expect(run(visitor, 40, { hour: 12 })).toEqual([]);
  expect(run(visitor, 3, { hour: 12 })).toEqual(['gaze']);
});
