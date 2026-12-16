import { plateUrl } from '../src/scenes/surface/plates';
import { describe, expect, test } from 'bun:test';
import { surfaces, vehicles } from '../src/config/surfaces';
import { terrain, siteSizes } from '../src/systems/exploration/terrain';
import { Rover } from '../src/systems/exploration/rover';
import { cargo, route, sequence, target } from '../src/systems/exploration/survey';
import { logRegion, atlas, surveyTotal } from '../src/config/atlas';
import { getTotalLevels } from '../src/config/LevelsConfig';

describe('surface exploration', () => {
  test('every world has reachable, separated discoveries and its own recorded event', async () => {
    expect(await Bun.file('public/assets/regions/atmosphere.webp').exists()).toBe(true);
    expect(surfaces).toHaveLength(getTotalLevels());
    expect(new Set(surfaces.map((s) => s.event)).size).toBe(14);
    expect(new Set(surfaces.map((s) => s.vehicle)).size).toBe(Object.keys(vehicles).length);
    for (const [i, world] of surfaces.entries()) {
      const level = i + 1;
      expect(await Bun.file('public/assets/regions/flow-' + level + '.webp').exists()).toBe(true);
      for (const row of [0, 1, 2]) expect(await Bun.file('public' + plateUrl(level, row)).exists()).toBe(true);
      for (const line of [world.line, world.reply])
        expect(await Bun.file('public/assets/voice/' + line + '.mp3').exists()).toBe(true);
      const points = route(level);
      expect(sequence(level).slice(0, 3).sort()).toEqual([0, 1, 2]);
      const rover = new Rover(world, cargo([]));
      let mask = 0;
      for (let step = 0; step < points.length; step++) {
        const index = target(points, rover.x, mask);
        expect(index).toBeGreaterThanOrEqual(0);
        const goal = points[index];
        const drive = Math.sign(goal - rover.x);
        for (let n = 0; n < 2000 && Math.abs(goal - rover.x) > 12; n++) {
          rover.step(0.05, { drive, brake: false, boost: true, lift: 0 });
        }
        expect(points.filter((x) => Math.abs(rover.x - x) < 155)).toEqual([goal]);
        mask |= 1 << index;
      }
      expect(target(points, rover.x, mask)).toBe(-1);
      points.forEach((point, i) => {
        const half = siteSizes[i] * 0.5;
        expect(terrain(world, point - half)).toBe(terrain(world, point));
        expect(terrain(world, point + half)).toBe(terrain(world, point));
      });
    }
  });
  test('landing twice gives the same permanent sample once, even without storage', () => {
    logRegion(7, 3);
    logRegion(7, 3);
    expect(cargo(atlas()).Resonance).toBe(1);
    logRegion(14, 4);
    expect(surveyTotal(atlas())).toBe(2);
    expect(atlas()[13]).toBe(16);
  });
  test('suspension and drive distance agree across frame rates', () => {
    const drive = (hz: number) => {
      const rover = new Rover(surfaces[6], cargo([]));
      for (let i = 0; i < 6 * hz; i++) rover.step(1 / hz, { drive: 1, boost: true, brake: false, lift: 0 });
      return rover;
    };
    const reference = drive(60);
    for (const hz of [30, 120]) {
      const rover = drive(hz);
      expect(rover.x).toBeCloseTo(reference.x, 3);
      expect(rover.y).toBeCloseTo(reference.y, 3);
    }
  });
});

test('the first coastal crest is a roll at cruise and a jump with a landing at boost', () => {
  for (const drive of [-1, 1])
    for (const boost of [false, true]) {
      const rover = new Rover(surfaces[0], cargo([]), 2730 - drive * 550);
      let air = 0,
        impact = 0;
      for (let i = 0; i < 600 && (rover.x - 2730) * drive < 520; i++) {
        rover.step(1 / 60, { drive, boost, brake: false, lift: 0 });
        if (rover.y - (rover.wheels[0] + 2 * rover.wheels[1] + rover.wheels[2]) / 4 > 6) air++;
        impact = Math.max(impact, rover.impact);
      }
      expect(air > 15).toBe(boost);
      if (boost) expect(impact).toBeGreaterThan(0);
    }
});

test('ships pitch up under thrust and down while braking in either direction', () => {
  for (const world of surfaces.filter((world) => vehicles[world.vehicle].lift))
    for (const drive of [-1, 1]) {
      const rover = new Rover(world, cargo([]));
      rover.step(0.1, { drive, boost: true, brake: false, lift: 0 });
      expect(rover.tilt).toBeGreaterThan(0);
      rover.step(0.05, { drive: 0, boost: false, brake: true, lift: 0 });
      expect(rover.tilt).toBeLessThan(0);
    }
});
