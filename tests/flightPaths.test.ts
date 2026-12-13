import { expect, test } from 'bun:test';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { getTotalLevels } from '../src/config/LevelsConfig';
import { createRunVariation } from '../src/systems/runVariation';
import { projectPassage, needsHorizon } from '../src/systems/flight/passage';
import { getPlanetIntermissionProfile } from '../src/scenes/planetIntermission/planetProfiles';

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
