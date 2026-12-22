import { spawnSync } from 'node:child_process';
import { gates } from '../src/config/gates';
import { surfaces, type Surface } from '../src/config/surfaces';
import { regionAt } from '../src/systems/exploration/survey';
import { createSeededRandom } from '../src/utils/seededRandom';
import { clamp, mix, smooth } from './worldBake';

/** Brush radius on a sheet of 1024-pixel frames. */
const BRUSH = 4;

function run(command: string, args: string[], input?: Uint8Array) {
  const result = spawnSync(command, args, { input, maxBuffer: 1 << 28 });
  if (result.status !== 0) throw new Error(result.stderr.toString());
  return result.stdout;
}
function read(path: string) {
  const data = run('dwebp', ['-quiet', path, '-pam', '-o', '-']);
  const end = data.indexOf('ENDHDR\n') + 7;
  const header = data.subarray(0, end).toString('latin1');
  const [width, height] = ['WIDTH', 'HEIGHT'].map((key) => Number(new RegExp(key + ' (\\d+)').exec(header)![1]));
  return { width: width!, height: height!, pixels: new Uint8ClampedArray(data.subarray(end)) };
}
type Sheet = ReturnType<typeof read>;

/**
 * Brush strokes: every pixel takes the colour of the calmest patch that touches it. Edges stay sharp and flat
 * renders break into dabs of paint.
 */
function brush({ width, height, pixels }: Sheet, radius: number) {
  const stride = width + 1;
  const sums = Array.from({ length: 6 }, () => new Float64Array(stride * (height + 1)));
  for (let y = 0; y < height; y++) {
    const row = new Float64Array(6);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const [r, g, b] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
      const a = pixels[i + 3]! / 255;
      const l = 0.3 * r + 0.59 * g + 0.11 * b;
      [r * a, g * a, b * a, a, l * a, l * l * a].forEach((value, k) => {
        row[k]! += value;
        const at = (y + 1) * stride + x + 1;
        sums[k]![at] = sums[k]![at - stride]! + row[k]!;
      });
    }
  }
  const out = new Uint8ClampedArray(pixels);
  const box = (k: number, x0: number, y0: number, x1: number, y1: number) =>
    sums[k]![y1 * stride + x1]! -
    sums[k]![y0 * stride + x1]! -
    sums[k]![y1 * stride + x0]! +
    sums[k]![y0 * stride + x0]!;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!pixels[i + 3]) continue;
      let r = 0,
        g = 0,
        b = 0,
        total = 0;
      for (let q = 0; q < 4; q++) {
        const x0 = Math.max(0, x - (q & 1 ? 0 : radius)),
          y0 = Math.max(0, y - (q & 2 ? 0 : radius));
        const x1 = Math.min(width, x + 1 + (q & 1 ? radius : 0)),
          y1 = Math.min(height, y + 1 + (q & 2 ? radius : 0));
        const n = box(3, x0, y0, x1, y1);
        if (n < 0.01) continue;
        const mean = box(4, x0, y0, x1, y1) / n;
        const spread = Math.max(0, box(5, x0, y0, x1, y1) / n - mean * mean);
        // The calmest patch wins, with a soft vote so strokes do not turn into blocks.
        const vote = 1 / (4 + spread) ** 3;
        r += (vote * box(0, x0, y0, x1, y1)) / n;
        g += (vote * box(1, x0, y0, x1, y1)) / n;
        b += (vote * box(2, x0, y0, x1, y1)) / n;
        total += vote;
      }
      if (!total) continue;
      out[i] = r / total;
      out[i + 1] = g / total;
      out[i + 2] = b / total;
    }
  return out;
}

/** Mean and spread of brightness and the two colour differences. */
function mood(pixels: ArrayLike<number>, use: (i: number) => boolean) {
  const sum = [0, 0, 0],
    square = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (!use(i)) continue;
    const parts = split(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
    parts.forEach((value, k) => {
      sum[k]! += value;
      square[k]! += value * value;
    });
    n++;
  }
  return sum.map((s, k) => ({ mean: s / n, spread: Math.sqrt(Math.max(1, square[k]! / n - (s / n) ** 2)) }));
}
const split = (r: number, g: number, b: number) => {
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  return [l, r - l, b - l] as const;
};

function paint(event: Surface['event'], suffix: string, side: number) {
  const spec = gates[event]!;
  const level = surfaces.findIndex((world) => world.event === event) + 1;
  const sheet = read(`public/assets/gates/${event}${suffix}.webp`);
  const { width, height } = sheet;
  const region = regionAt(spec.x);
  const plate = read(`public/assets/${region ? `regions/${level}-${region}` : `surfaces/${level}`}.webp`);
  // The band of the painting that stands behind the gate.
  const behind = mood(plate.pixels, (i) => {
    const y = Math.floor(i / 4 / plate.width) / plate.height;
    return y > 0.3 && y < 0.8 && (i / 4) % 5 === 0;
  });
  const own = mood(sheet.pixels, (i) => sheet.pixels[i + 3]! > 200 && (i / 4) % width < side * 2);
  const out = brush(sheet, suffix ? BRUSH - 1 : BRUSH);
  const random = createSeededRandom(event + ' paint');
  const table = Float32Array.from({ length: 4096 }, random);
  const noise = (x: number, y: number, size: number) => {
    const u = x / size,
      v = y / size;
    const i = Math.floor(u),
      j = Math.floor(v),
      a = smooth(u - i),
      b = smooth(v - j);
    const at = (p: number, q: number) => table[(p * 57 + q * 311) & 4095]!;
    return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b) - 0.5;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!out[i + 3]) continue;
      const frame = Math.floor(x / side);
      // The lamp frames only add light.
      if (!suffix && frame > 1) {
        for (let k = 0; k < 3; k++) out[i + k] = sheet.pixels[i + k]!;
        continue;
      }
      const [l, warm, cold] = split(out[i]!, out[i + 1]!, out[i + 2]!);
      const lamp = clamp((l - 185) / 45);
      const near = (value: number, k: number, pull: number) => {
        const from = own[k]!,
          to = behind[k]!;
        return mix(value, to.mean + ((value - from.mean) * to.spread) / from.spread, pull * (1 - lamp));
      };
      // Weather stains and brushwork, larger than any brick.
      const wear =
        1 + (0.34 * noise(x, y * 0.5, 74) + 0.24 * noise(x * 1.7, y, 21) + 0.14 * noise(x, y * 2.2, 8)) * (1 - lamp);
      // Light comes from the sky. The foot stands in the shade of the ground.
      const fall = suffix ? 1 : mix(1.08, 0.6, smooth(clamp((y / height - 0.15) / 0.55)));
      const light = near(l, 0, 0.3) * wear * mix(fall, 1, lamp);
      const r = near(warm, 1, 0.5) * wear,
        b = near(cold, 2, 0.5) * wear;
      out[i] = light + r;
      out[i + 1] = light - (0.3 * r + 0.11 * b) / 0.59;
      out[i + 2] = light + b;
    }
  const head = Buffer.from(
    `P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`,
    'latin1'
  );
  const target = `public/assets/gates/${event}${suffix}-painted.webp`;
  run('cwebp', ['-quiet', '-q', '84', '-m', '6', '-o', target, '--', '-'], Buffer.concat([head, new Uint8Array(out.buffer)]));
}

if (import.meta.main) {
  const selected = process.argv.slice(2);
  for (const { event } of surfaces) {
    if (!gates[event] || (selected.length && !selected.includes(event))) continue;
    paint(event, '', 1024);
    if (gates[event]!.parts) paint(event, '-parts', 640);
  }
}
