import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { surfaces, type Surface } from '../src/config/surfaces';
import { createSeededRandom } from '../src/utils/seededRandom';
import { clamp, mix, smooth } from './worldBake';

// Joint spacing, bedding frequency, dip, fracture depth and wind polish.
const beds: Record<Exclude<Surface['event'], 'beacon' | 'migration'>, number[]> = {
  shoal: [31, 26, -5, 0.82, 0.18],
  leviathan: [12, 8, 2, 1, 0.58],
  embers: [21, 14, -8, 1.3, 0.23],
  clock: [44, 18, 1, 0.69, 0.14],
  nursery: [39, 13, -2, 0.28, 0.61],
  choir: [23, 21, -19, 1.07, 0.27],
  windows: [18, 32, 13, 0.57, 0.67],
  sails: [36, 17, -8, 0.82, 0.46],
  gravity: [16, 11, 12, 1.24, 0.38],
  garden: [28, 12, 3, 0.42, 0.12],
  suns: [14, 28, 1, 0.06, 0.83],
  dawn: [33, 22, 6, 0.52, 0.31],
};

export function materialField(event: Surface['event']) {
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
  if (event === 'migration') {
    // The foreshortened bank compresses V. Overlap soft lobes rather than
    // cutting a cellular boundary through the middle of a cloud.
    function billows(u: number, v: number, w: number, h: number) {
      const x = u * w,
        y = v * h;
      let density = 0;
      for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
        for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
          const dx = i + 0.1 + 0.8 * at(i, j, w, h) - x;
          const dy = j + 0.1 + 0.8 * at(i, j, w, h, 2477) - y;
          density += Math.max(0, 1 - dx * dx - dy * dy) ** 3;
        }
      }
      return density / (0.55 + density);
    }
    return (u: number, v: number) => {
      const curl = noise(u, v, 29, 5) + 0.42 * noise(u, v, 73, 11);
      const s = u + 0.022 * noise(u, v, 13, 4) + 0.006 * curl;
      const t = v + 0.25 * noise(u, v, 8, 2) + 0.083 * curl;
      const bank = billows(s, t, 14, 3);
      const tuft = billows(s + 0.003 * curl, t + 0.08 * bank, 48, 7);
      const mist = noise(s, t, 115, 17) + 0.46 * noise(s, t, 253, 37);
      return clamp(0.17 + 0.52 * bank + 0.25 * tuft + 0.24 * noise(u, v, 9, 2) + 0.096 * mist);
    };
  }
  if (event === 'beacon') {
    return (u: number, v: number) => {
      // An integral shear closes the wind field across the tile. The
      // sharper lee faces shelter patches of fine ripples from the wind.
      const drift = noise(u, v, 7, 2);
      const s = u + 0.015 * noise(u, v, 18, 3);
      const t = v + u + 0.32 * drift + 0.082 * noise(u, v, 25, 4);
      const slope = noise(s, t, 11, 4) + 0.26 * noise(s, t, 37, 7);
      const lee = smooth(clamp(0.5 - 8 * slope));
      const ripple = noise(s, t - 3 * u, 61, 13) + 0.54 * noise(s, t, 154, 19);
      const grit = noise(u, v, 357, 91);
      return clamp(0.64 + 0.19 * drift + 0.21 * slope - 0.1 * lee + (0.12 - 0.08 * lee) * ripple + 0.072 * grit);
    };
  }
  const [count, layers, dip, fracture, polish] = beds[event];
  const fbm = (u: number, v: number, w: number, h: number, octaves: number) => {
    let sum = 0,
      gain = 1;
    for (let k = 0; k < octaves; k++) {
      sum += gain * noise(u, v, w << k, h << k);
      gain *= 0.52;
    }
    return sum;
  };
  /** Nearest block: distance to its joint, and the slope its broken face was left with. */
  function block(x: number, y: number, w: number, h: number) {
    let first = 10,
      second = 10,
      face = 0;
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
      for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
        const dx = i + 0.08 + 0.84 * at(i, j, w, h) - x;
        const dy = j + 0.08 + 0.84 * at(i, j, w, h, 2477) - y;
        const r = dx * dx + dy * dy;
        if (r < first) {
          second = first;
          first = r;
          face = dx * (at(i, j, w, h, 911) - 0.5) + dy * (at(i, j, w, h, 5023) - 0.35);
        } else second = Math.min(second, r);
      }
    return [Math.sqrt(second) - Math.sqrt(first), face] as const;
  }
  return (u: number, v: number) => {
    const sweep = noise(u, v, 5, 3),
      fold = fbm(u, v, 9, 6, 3);
    const s = u + 0.05 * fold + 0.012 * fbm(u, v, 46, 26, 2);
    const t = v + 0.1 * sweep + 0.05 * fold + 0.012 * fbm(u + 0.37, v, 41, 29, 2);
    // Beds weather into ledges: a slow rise, then a sharp drop with shade beneath it.
    const course = layers * t + dip * s + 0.5 * fold;
    const ledge = course - Math.floor(course);
    const bed =
      ledge * 0.75 - smooth(clamp((ledge - 0.8) * 5)) * 0.75 + 0.16 * Math.sin(course * Math.PI * 8 + fold * 9);
    // Large blocks break along the beds. Most joints heal over, so no block is ever outlined all the way round.
    const wide = Math.max(3, Math.round(count / 3)),
      tall = Math.max(2, Math.round(count / 5));
    const [joint, face] = block(s * wide, t * tall, wide, tall);
    const [chip, chipFace] = block(s * wide * 3 + 0.4, t * tall * 4, wide * 3, tall * 4);
    const open = smooth(clamp(0.5 + 2.4 * noise(u, v, 13, 7)));
    const split = Math.exp(-joint * 26) * open + 0.34 * Math.exp(-chip * 15) * (1 - open);
    const grit = fbm(s, t, 61, 37, 4);
    return clamp(
      0.52 +
        0.2 * sweep +
        0.3 * fold +
        fracture * (0.42 * face + 0.16 * chipFace - 0.3 * split) +
        (bed - 0.3) * (0.13 + 0.1 * polish) +
        grit * (0.3 - 0.19 * polish)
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
  const selected = process.argv.slice(2).filter((arg) => arg !== '--hd');
  for (const name of selected) {
    if (!surfaces.some(({ event }) => event === name)) throw new Error(`Unknown material: ${name}`);
  }
  const directory = hd ? 'public/assets/hd/terrain' : 'public/assets/materials';
  mkdirSync(directory, { recursive: true });
  const width = hd ? 2048 : 1024,
    height = width / 2;
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  for (const { event, vehicle } of surfaces) {
    if (selected.length && !selected.includes(event)) continue;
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
