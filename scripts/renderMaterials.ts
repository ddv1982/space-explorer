import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { surfaces, type Surface } from '../src/config/surfaces';
import { createSeededRandom } from '../src/utils/seededRandom';
import { clamp, mix, smooth } from './worldBake';

// Joint spacing, bedding frequency, dip, fracture depth and wind polish.
const beds: Record<Surface['event'], number[]> = {
  shoal: [31, 26, -5, 0.82, 0.18],
  leviathan: [12, 8, 2, 1, 0.58],
  embers: [21, 14, -8, 1.3, 0.23],
  clock: [44, 18, 1, 0.69, 0.14],
  nursery: [39, 13, -2, 0.28, 0.61],
  beacon: [13, 36, 7, 0.09, 0.93],
  choir: [23, 21, -19, 1.07, 0.27],
  windows: [18, 32, 13, 0.57, 0.67],
  sails: [36, 17, -8, 0.82, 0.46],
  gravity: [16, 11, 12, 1.24, 0.38],
  garden: [28, 12, 3, 0.42, 0.12],
  suns: [14, 28, 1, 0.06, 0.83],
  migration: [10, 23, -12, 0.23, 0.79],
  dawn: [33, 22, 6, 0.52, 0.31],
};

export function materialField(event: Surface['event']) {
  const [count, layers, dip, fracture, polish] = beds[event];
  const random = createSeededRandom(event);
  const values = Float32Array.from({ length: 65536 }, random);
  function at(i: number, j: number, w: number, h: number, offset = 0) {
    return values[(Math.imul(((i % w) + w) % w, 173) + Math.imul(((j % h) + h) % h, 3571) + offset) & 65535];
  }
  function noise(u: number, v: number, w: number, h: number) {
    const x = u * w,
      y = v * h,
      i = Math.floor(x),
      j = Math.floor(y),
      t = smooth(x - i);
    return (
      mix(
        mix(at(i, j, w, h), at(i + 1, j, w, h), t),
        mix(at(i, j + 1, w, h), at(i + 1, j + 1, w, h), t),
        smooth(y - j)
      ) - 0.5
    );
  }
  return (u: number, v: number) => {
    const sweep = noise(u, v, 7, 5),
      fold = noise(u, v, 17, 11),
      grit = noise(u, v, 347, 171);
    const s = u + 0.053 * fold + 0.008 * noise(u, v, 88, 44);
    const t = v + 0.073 * sweep + 0.019 * fold + 0.005 * noise(u, v, 96, 55);
    const rows = Math.round(count / 2),
      x = s * count,
      y = t * rows;
    let first = 10,
      second = 10,
      stone = 0;
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
      for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
        const dx = i + 0.15 + 0.7 * at(i, j, count, rows) - x;
        const dy = j + 0.15 + 0.7 * at(i, j, count, rows, 2477) - y;
        const r = dx * dx + dy * dy;
        if (r < first) {
          second = first;
          first = r;
          stone = at(-i, -j, count, rows) - 0.5;
        } else second = Math.min(second, r);
      }
    }
    const joint = smooth(clamp((Math.sqrt(second) - Math.sqrt(first)) * 9));
    const phase = Math.PI * 2 * (layers * t + dip * s + 0.34 * fold);
    const bed = Math.sin(phase) + 0.39 * Math.sin(phase * 2 + 0.6) + 0.14 * Math.sin(phase * 5);
    const sand = noise(s, t, 73, 53) * 0.21 + noise(s, t, 159, 92) * 0.15 + grit * 0.115;
    const blocks = (joint - 1) * 0.27 + joint * stone * 0.21 - first * 0.12;
    return clamp(
      0.56 + 0.29 * sweep + 0.23 * fold + blocks * fracture + bed * (0.047 + 0.09 * polish) + sand * (1 - 0.59 * polish)
    );
  };
}

export function materialMaps(event: Surface['event'], width = 1024, height = 512) {
  const field = materialField(event);
  const heights = Float32Array.from({ length: width * height }, (_, i) =>
    field((i % width) / width, Math.floor(i / width) / height)
  );
  const albedo = new Uint8ClampedArray(heights.length * 3);
  const normal = new Uint8ClampedArray(albedo.length);
  const slope = width >= 2048 ? 8 : 4;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const dx = (heights[y * width + ((x + width - 1) % width)] - heights[y * width + ((x + 1) % width)]) * slope;
      const dy = (heights[((y + 1) % height) * width + x] - heights[((y + height - 1) % height) * width + x]) * slope;
      const scale = 127.5 / Math.hypot(dx, dy, 1);
      normal.set([127.5 + scale * dx, 127.5 + scale * dy, 127.5 + scale], 3 * i);
      // Red doubles as height for the cross-section, ford and skimmer passes.
      const h = heights[i] * 255;
      albedo.set([h, 12 + h * 0.94, 26 + h * 0.84], 3 * i);
    }
  return { albedo, normal };
}

if (import.meta.main) {
  const hd = process.argv.includes('--hd');
  const directory = hd ? 'public/assets/hd/terrain' : 'public/assets/materials';
  mkdirSync(directory, { recursive: true });
  const width = hd ? 2048 : 1024,
    height = width / 2;
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  for (const { event, vehicle } of surfaces) {
    const { albedo, normal } = materialMaps(event, width, height);
    for (const pixels of [albedo, normal]) {
      if (hd && pixels === normal && vehicle === 'Skimming') continue;
      const path = `${directory}/${event}${pixels === normal ? '-normal' : ''}.webp`;
      const result = spawnSync('cwebp', ['-quiet', '-q', hd ? '81' : '84', '-m', '5', '-o', path, '--', '-'], {
        input: Buffer.concat([header, new Uint8Array(pixels.buffer)]),
      });
      if (result.status !== 0) throw new Error(result.stderr.toString());
    }
  }
}
