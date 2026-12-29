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
  expect(run(visitor, 9)).toEqual([]);
  expect(run(visitor, 2)).toEqual(['ripple']);
  expect(run(visitor, 80)).toEqual(['gaze', 'descent']);
  expect(mask(1)).toBe(known.ripple | known.gaze | known.descent);
  expect(run(visitor, 145)).toEqual(['greeting', 'descent']);
  for (const roll of [0, 0.5, 1]) {
    const again = new Visitor(1, tempo, () => roll);
    expect(again.met).toBe(true);
    expect(run(again, 11, { hour: 12 })).toEqual(['descent']);
    expect(run(again, 175, { hour: 12 })).toEqual(['greeting', 'descent']);
  }
});

test('a moving pilot gets the same introduction and can resume it on the next visit', () => {
  const visitor = new Visitor(2, tempo, () => 0.5);
  run(visitor, 22, { speed: 200 });
  expect(mask(2)).toBe(known.ripple);
  expect(run(visitor, 2, { speed: 200 })).toEqual(['gaze']);
  visitors.add(6, known.ripple);
  const driver = new Visitor(6, tempo, () => 0.5);
  expect(run(driver, 45, { speed: 200 })).toEqual(['gaze', 'descent']);
});

test('the descent waits for a clear sky even at noon', () => {
  visitors.add(3, known.ripple | known.gaze);
  const visitor = new Visitor(3, tempo, () => 0.5);
  expect(run(visitor, 60, { hour: 12, open: false })).toEqual([]);
  expect(run(visitor, 1, { hour: 12 })).toEqual(['descent']);
  run(visitor, 10);
  expect(visitor.hush).toBeGreaterThan(0.9);
});

test('driving into the grotto ends a descent softly, and a missed one comes back', () => {
  visitors.add(4, known.ripple | known.gaze);
  const visitor = new Visitor(4, tempo, () => 0.5);
  run(visitor, 20);
  expect(visitor.kind).toBe('descent');
  let before = visitor.presence;
  for (let t = 0; t < 3 && visitor.active; t += dt) {
    visitor.step(dt, 19, 200, true, true);
    expect(before - visitor.presence).toBeLessThan(0.05);
    before = visitor.presence;
  }
  expect(visitor.active).toBe(false);
  expect(mask(4) & known.descent).toBe(0);
  expect(run(visitor, 3, { hour: 12 })).toEqual(['descent']);
  run(visitor, overhead, { hour: 12 });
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

test('a still sky never blocks the meeting; at night the creature lingers at the encounter', () => {
  const visitor = new Visitor(8, tempo, () => 0.5);
  expect(run(visitor, 85, { hour: 11 })).toEqual(['ripple', 'gaze', 'descent']);
  expect(visitor.met).toBe(true);
  visitors.add(9, known.ripple | known.gaze);
  const day = new Visitor(9, tempo);
  const night = new Visitor(9, tempo);
  for (let t = 0; t < 45; t += dt) {
    day.step(dt, 8 + t / 15, 0, true);
    night.step(dt, 20 + t / 15, 0, true);
  }
  expect(day.active).toBe(false);
  expect(night.kind).toBe('descent');
  expect(night.met).toBe(true);
  run(night, 6);
  expect(night.active).toBe(false);
});

test('a meeting in another tab is not introduced again', () => {
  const visitor = new Visitor(10, tempo, () => 0.5);
  visitors.add(10, 7);
  expect(run(visitor, 12)).toEqual(['descent']);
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
