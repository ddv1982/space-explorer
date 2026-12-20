import { expect, test } from 'bun:test';
import { statSync } from 'node:fs';
import { surfaces } from '../src/config/surfaces';
import { materialField, materialMaps } from '../scripts/renderMaterials';

test('the crossing sheets keep alpha channels and complete frame grids', async () => {
  for (const [name, width, height] of [
    ['ferry', 384 * 2, 192 * 2],
    ['coaches', 1280, 76 * 2],
    ['rail', 128, 256],
    ['escapement', 224, 224],
  ] as const) {
    const file = Bun.file(new URL(`../public/assets/surfaces/${name}.webp`, import.meta.url));
    const header = Buffer.from(await file.slice(0, 30).arrayBuffer());
    if (header.toString('ascii', 8, 16) === 'WEBPVP8X') {
      expect(header[20] & 16).toBe(16);
      expect(header.readUIntLE(24, 3) + 1).toBe(width);
      expect(header.readUIntLE(27, 3) + 1).toBe(height);
    } else {
      expect(header.toString('ascii', 8, 16)).toBe('WEBPVP8L');
      // VP8L packs two 14-bit dimensions and the alpha flag into one word.
      const bits = header.readUInt32LE(21);
      expect(bits & (1 << 28)).not.toBe(0);
      expect((bits & 16383) + 1).toBe(width);
      expect(((bits >> 14) & 16383) + 1).toBe(height);
    }
  }
});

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
