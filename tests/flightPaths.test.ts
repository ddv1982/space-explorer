import {
  companionX,
  outsideFlightArea,
  combatWidth,
  encounterWidth,
  flightInset,
  flightX,
  movementBuffer,
} from '../src/utils/flightFrame';
import { expect, test } from 'bun:test';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { getTotalLevels } from '../src/config/LevelsConfig';
import { createRunVariation } from '../src/systems/runVariation';
import { projectPassage, needsHorizon } from '../src/systems/flight/passage';
import { getPlanetIntermissionProfile } from '../src/config/planetSelectors';

test('every sector has three reachable, distinct flight paths and older saves have a fixed approach', () => {
  expect(SECTOR_PATHS).toHaveLength(getTotalLevels());
  const names = new Set<string>();
  const pairs = new Set<string>();
  SECTOR_PATHS.forEach(({ paths }, i) => {
    const level = i + 1;
    expect(createRunVariation(0, level).sky.pathIndex).toBe(0);
    const routes = new Set(Array.from({ length: 100 }, (_, seed) => createRunVariation(seed + 1, level).sky.pathIndex));
    expect([...routes].sort()).toEqual([0, 1, 2]);
    expect(new Set(paths.map((p) => p.track)).size).toBe(3);
    for (const p of paths) {
      names.add(p.name);
      pairs.add([...p.encounters].sort().join('/'));
      if (p.track === 'rings') expect(getPlanetIntermissionProfile(level).rings).toBe(true);
    }
  });
  expect(names.size).toBe(getTotalLevels() * 3);
  expect(pairs.size).toBe(getTotalLevels() * 3);
});

test('mirrored paths reflect the horizon without changing depth or lighting and settle at arrival', () => {
  for (const { paths } of SECTOR_PATHS)
    for (const path of paths) {
      for (const [w, h] of [
        [2560, 1080],
        [390, 844],
      ]) {
        const sample = (p: number, mirror = false) => projectPassage(path, p, mirror, w, h);
        for (const p of [0, 0.28, 0.56, 0.81, 1]) {
          const current = sample(p);
          const mirror = sample(p, true);
          expect(mirror.x + current.x).toBeCloseTo(w);
          expect(mirror.diameter).toBe(current.diameter);
          expect(mirror.strength).toBe(current.strength);
          expect(current.diameter).toBeGreaterThan(0);
        }
        expect(sample(1.2)).toEqual(sample(1));
      }
    }
});

test('the high resolution hemisphere covers every visible horizon pixel in either orientation', () => {
  const path = SECTOR_PATHS[0].paths[0];
  expect(needsHorizon(path, 390, 844, 4096)).toBe(false);
  expect(needsHorizon(path, 1280, 720, 2048)).toBe(false);
  expect(needsHorizon(path, 2560, 1080, 4096)).toBe(true);
  expect(needsHorizon(SECTOR_PATHS[0].paths[1], 2560, 1080, 4096)).toBe(false);
  for (const [w, h] of [
    [2560, 1080],
    [390, 844],
    [800, 800],
  ])
    for (let frame = 0; frame <= 100; frame++) {
      expect(projectPassage(path, frame / 100, false, w, h).x).toBeGreaterThanOrEqual(w);
      expect(projectPassage(path, frame / 100, true, w, h).x).toBeLessThanOrEqual(0);
    }
});

test('scenery can grow beyond combat without moving flight bearings apart', () => {
  const full = { width: 3440, height: 1440 };
  const half = { width: 1720, height: 1440 };
  expect(movementBuffer(full)).toBe(80);
  expect(movementBuffer({ width: 1320, height: 600 })).toBe(20);
  expect(movementBuffer({ width: 1920, height: 1080 })).toBe(0);
  expect(combatWidth(full)).toBe(1280);
  expect(encounterWidth(full)).toBe(1280);
  expect(combatWidth({ width: 2560, height: 1080 })).toBe(1280);
  expect(combatWidth({ width: 1920, height: 1080 })).toBe(1920);
  // Halfway between 16:9 and 21:9 the change is gradual, including during a live resize.
  expect(combatWidth({ width: 2220, height: 1080 })).toBe(1600);
  expect(combatWidth({ width: 2520, height: 1080 })).toBe(1280);
  for (const height of [600, 720, 1080, 1440]) {
    expect(combatWidth({ width: 1280, height })).toBe(1280);
    expect(movementBuffer({ width: 1280, height })).toBe(0);
    expect(flightInset({ width: 1280, height })).toBe(0);
  }
  expect(combatWidth(half)).toBe(half.width);
  for (const size of [
    full,
    half,
    { width: 5120, height: 1440 },
    { width: 1920, height: 1080 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const inset = flightInset(size);
    expect(flightX(size, 0)).toBe(inset);
    expect(flightX(size, 0.5)).toBe(size.width / 2);
    expect(flightX(size, 1)).toBe(size.width - inset);
    if (size.width <= 1024) expect(inset).toBe(0);
  }
  expect(flightX({ width: 5120, height: 1440 }, 0.71) - 2560).toBeCloseTo(flightX(full, 0.71) - 1720);
});

test('both companion shots start in bounds when hugging either edge', () => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 1280, height: 720 },
    { width: 3440, height: 1440 },
  ]) {
    const edge = 12 - movementBuffer(size);
    for (const pilot of [edge, combatWidth(size) - edge]) {
      for (const offset of [-46, 34]) {
        const gun = companionX(size, pilot, offset);
        expect(outsideFlightArea(size, gun, 300, 0)).toBe(false);
        expect(Math.abs(gun - pilot)).toBeGreaterThanOrEqual(Math.abs(offset));
      }
    }
  }
});

test('every destination grows and its centre stays in the upper three quarters at arrival', () => {
  const reach = (pose: ReturnType<typeof projectPassage>, width: number) =>
    pose.diameter / 2 - Math.abs(pose.x - width / 2);
  for (const { paths } of SECTOR_PATHS)
    for (const path of paths)
      for (const [w, h] of [
        [390, 844],
        [844, 390],
        [1280, 720],
        [3440, 1440],
      ]) {
        const first = projectPassage(path, 0, false, w, h);
        const last = projectPassage(path, 1, false, w, h);
        expect(last.diameter, path.name).toBeGreaterThan(first.diameter);
        expect(last.y, path.name).toBeLessThan(h * 0.75);
        expect(reach(last, w), path.name).toBeGreaterThan(reach(first, w));
      }
});

test('Umbral Rook keeps the station shadow at the third pass on all three approaches', () => {
  // At 55% of travel the transponder is crossing the lane. Its off-radar
  // zone is cast away from this sun position, measured before the reframe.
  const suns = [
    [827.11, 155.65],
    [925.12, 132.89],
    [898.49, 307.91],
  ];
  for (const [i, path] of SECTOR_PATHS[7].paths.entries()) {
    const { x, y, diameter, sunX, sunY } = projectPassage(path, 0.55, false, 1280, 720);
    expect(x - diameter * sunX, path.name).toBeCloseTo(suns[i][0], 1);
    expect(y - diameter * sunY, path.name).toBeCloseTo(suns[i][1], 1);
  }
});

test('the destination is prominent at launch and keeps growing as dawn moves along the limb', () => {
  for (const { paths } of SECTOR_PATHS)
    for (const path of paths) {
      const sample = (p: number) => projectPassage(path, p, false, 1280, 720);
      const start = sample(0);
      const horizon = sample(1);
      expect(horizon.sunX).toBe(0.432);
      expect(horizon.sunY).toBe(0.25);
      if (path.cover) {
        for (const p of [0, 0.18, 0.38, 0.63, 0.82]) {
          expect(sample(p).sunX).toBe(horizon.sunX);
          expect(sample(p).sunY).toBe(horizon.sunY);
        }
        continue;
      }
      // A closer first view still leaves room to more than double in size.
      expect(start.diameter, path.name).toBeGreaterThanOrEqual(start.span * 0.35);
      expect(horizon.diameter, path.name).toBeGreaterThan(start.diameter * 2);
      expect(sample(path.closest).sunY).toBeLessThan(start.sunY / 2);
      let previous = start;
      for (let frame = 1; frame <= 100; frame++) {
        const now = sample(frame / 100);
        expect(Math.hypot(now.sunX, now.sunY)).toBeCloseTo(0.5, 2);
        expect(now.diameter, path.name).toBeGreaterThan(previous.diameter);
        expect(now.diameter - previous.diameter).toBeLessThan(now.span * 0.05);
        previous = now;
      }
    }
});
