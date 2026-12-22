import { expect, test } from 'bun:test';
import { readFileSync, statSync } from 'node:fs';
import { surfaces } from '../src/config/surfaces';
import { GROUND_TILES, LIP, sheetDepth, sheetRow } from '../src/config/groundLayout';
import { circumference } from '../src/systems/exploration/survey';
import { groundField, groundSheet, normals, ROADS } from '../scripts/renderGround';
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

test('each road has its own painted ground that closes on itself, in both sizes', () => {
  expect<string[]>([...ROADS].sort()).toEqual(
    surfaces
      .filter(({ vehicle }) => vehicle !== 'Skimming')
      .map(({ event }) => event)
      .sort()
  );
  for (const d of [-180, -48, 0, 42, LIP, 64, 180, 304, 900, 1580]) expect(sheetDepth(sheetRow(d))).toBeCloseTo(d, 6);
  // The painter also asks for the margins outside the mesh, down to the last row of the large sheet.
  for (const v of [0.5 / 1024, 0.01, 0.5, 0.985, 1 - 0.5 / 1024]) expect(sheetRow(sheetDepth(v))).toBeCloseTo(v, 6);
  expect(sheetDepth(1 - 0.5 / 1024)).toBeGreaterThan(sheetDepth(1 - 1.5 / 1024));
  const width = 256,
    height = 64;
  const seen = new Set<string>();
  let bytes = 0;
  for (const event of ROADS) {
    const { albedo, heights } = groundSheet(event, width, height);
    const field = groundField(event);
    for (const d of [-120, 0, LIP, 90, 200, 900]) {
      const start = { ...field(0, d) },
        end = field(circumference / GROUND_TILES, d);
      for (const part of ['r', 'g', 'b', 'h'] as const) expect(end[part]).toBeCloseTo(start[part], 6);
    }
    // Every normal points out of the ground.
    normals(heights, width, height).forEach((value, i) => i % 3 === 2 && expect(value).toBeGreaterThan(127));
    seen.add(albedo.join());
    // Across the wrap the picture changes no more than between two columns inside it.
    const change = (a: number, b: number) => {
      let sum = 0;
      for (let y = 0; y < height; y++)
        for (let c = 0; c < 3; c++)
          sum += Math.abs(albedo[(y * width + a) * 3 + c]! - albedo[(y * width + b) * 3 + c]!);
      return sum;
    };
    const inside = Math.max(...Array.from({ length: width - 1 }, (_, x) => change(x, x + 1)));
    expect(change(width - 1, 0), event).toBeLessThanOrEqual(inside);
    for (const name of [event, event + '-normal']) {
      // The GPU repeats only sheets whose sides are powers of two.
      for (const [folder, wide] of [
        ['ground', 2048],
        ['hd/ground', 4096],
      ] as const) {
        const file = readFileSync(new URL(`../public/assets/${folder}/${name}.webp`, import.meta.url));
        const side = name === event ? wide : wide / 2;
        expect(file.toString('latin1', 12, 16)).toBe('VP8 ');
        expect([file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]).toEqual([side, side / 4]);
        if (folder === 'ground') bytes += file.length;
      }
    }
  }
  expect(seen.size).toBe(ROADS.length);
  expect(bytes).toBeLessThan(2 * 1024 * 1024);
});
