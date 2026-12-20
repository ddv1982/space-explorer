import { spawnSync } from 'node:child_process';
import { createSeededRandom } from '../src/utils/seededRandom';

export const random = createSeededRandom('expedition');
export const samples = Float32Array.from({ length: 65536 }, () => random() * 2 - 1);
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function noise(x: number, y: number) {
  const u = Math.floor(x),
    v = Math.floor(y);
  const i = u + v * 256;
  const a = smooth(x - u),
    b = smooth(y - v);
  return mix(
    mix(samples[i & 65535], samples[(i + 1) & 65535], a),
    mix(samples[(i + 256) & 65535], samples[(i + 257) & 65535], a),
    b
  );
}
export function field(x: number, y: number, gain = 0.56) {
  let f = 0,
    amplitude = 0.55;
  for (let i = 0; i < 8; i++) {
    f += amplitude * noise(x, y);
    const next = 1.69 * x - 1.17 * y + 18;
    y = 1.17 * x + 1.69 * y + 7;
    x = next;
    amplitude *= gain;
  }
  return f;
}

export function bake(name: string | null, width: number, height: number, shade: (x: number, y: number) => number[]) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      rgba.set(shade((2 * x + 1 - width) / width, (2 * y + 1 - height) / height), (x + y * width) * 4);
    }
  const pixels = new Uint8Array(rgba.buffer);
  if (name) writeWebP(name, width, height, pixels);
  return pixels;
}

function encodeArgs(name: string): string[] {
  if (name === 'portrait-hd-11' || name === 'portrait-hd-14') return ['-m', '6', '-q', '65'];
  const alpha = name.startsWith('weather-') || name.startsWith('ring-arc') ? ['-alpha_q', '70'] : [];
  const quality =
    name === 'dust'
      ? '86'
      : name === 'atmosphere' || name === 'chart'
        ? '83'
        : name.startsWith('planet-')
          ? '78'
          : '75';
  return ['-m', '6', ...alpha, '-q', quality];
}

export function writeWebP(
  name: string,
  width: number,
  height: number,
  pixels: Uint8Array,
  options: string[] = [],
  directory: 'regions' | 'planets' = 'planets'
) {
  const header = Buffer.from(`P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`);
  const result = spawnSync(
    'cwebp',
    ['-quiet', ...options, ...encodeArgs(name), '-o', `public/assets/${directory}/${name}.webp`, '--', '-'],
    {
      input: Buffer.concat([header, pixels]),
    }
  );
  if (result.status !== 0) throw new Error(result.stderr.toString());
}
