import { expect, test } from 'bun:test';
import { statSync } from 'node:fs';
import { surfaces } from '../src/config/surfaces';
import { materialField, materialMaps } from '../scripts/renderMaterials';

test('every planetary material tiles across both axes and has a distinct repeatable height field', () => {
  const signatures = new Set<string>();
  let bytes = 0;
  for (const { event, vehicle } of surfaces) {
    const field = materialField(event);
    for (let i = 0; i < 64; i++) {
      const t = i / 64;
      expect(field(t, 0)).toBeCloseTo(field(t, 1), 9);
      expect(field(0, t)).toBeCloseTo(field(1, t), 9);
    }
    const { normal, albedo } = materialMaps(event, 32, 16);
    expect(materialMaps(event, 32, 16)).toEqual({ normal, albedo });
    signatures.add(albedo.join(','));
    for (let i = 0; i < normal.length; i += 3) {
      expect(normal[i + 2]).toBeGreaterThan(127);
      expect(
        Math.abs(Math.hypot(normal[i] - 127.5, normal[i + 1] - 127.5, normal[i + 2] - 127.5) - 127.5)
      ).toBeLessThan(1);
    }
    for (const suffix of ['', '-normal']) {
      if (!suffix || vehicle !== 'Skimming')
        expect(
          statSync(new URL(`../public/assets/hd/terrain/${event}${suffix}.webp`, import.meta.url)).size
        ).toBeGreaterThan(0);
      bytes += statSync(new URL(`../public/assets/materials/${event}${suffix}.webp`, import.meta.url)).size;
    }
  }
  expect(signatures.size).toBe(surfaces.length);
  expect(bytes).toBeLessThan(5 * 1024 * 1024);
});
