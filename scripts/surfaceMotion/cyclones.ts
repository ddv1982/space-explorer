import { execFileSync } from 'node:child_process';
import { cyclones } from '../../src/config/cyclones';
import { clamp, smooth, writeWebP } from '../worldBake';

// Highest solid edge of the two paintings, in a 1000 × 500 proof.
// Both the source exclusion and the static foreground use this trace.
// prettier-ignore
const ridges = [
  [[0,145],[70,139],[110,142],[142,166],[169,158],[182,154],[200,171],[232,180],[277,204],
   [320,204],[353,201],[375,190],[390,180],[407,167],[418,171],[439,158],[459,145],[481,151],
   [507,157],[536,165],[566,171],[593,163],[618,165],[626,131],[639,114],[648,109],[653,86],
   [673,91],[701,81],[711,81],[742,108],[759,105],[815,75],[865,33],[1000,0]],
  [[0,184],[39,182],[58,164],[74,201],[95,196],[105,211],[135,215],[162,206],[182,193],
   [205,230],[231,226],[255,240],[266,230],[300,248],[332,242],[377,258],[448,262],[514,266],
   [547,257],[577,250],[623,245],[647,239],[691,236],[696,228],[775,219],[808,199],
   [827,201],[847,187],[861,197],[895,196],[912,177],[937,186],[1000,170]],
];

export const iceEdge = (row: number, u: number) => ridge(ridges[row], u);

/** Height of a traced ridge, from 0 at the top of the painting, where `u` runs along its width. */
export function ridge(points: number[][], u: number) {
  const x = clamp(u) * 1000;
  const i = points.findIndex(([end]) => end > x);
  if (i < 1) return points[points.length - 1][1] / 500;
  const [left, a] = points[i - 1];
  const [right, b] = points[i];
  return (a + ((b - a) * (x - left)) / (right - left)) / 500;
}

// Two rectangular cloud discs in one square texture. Continue cropped arms
// around their own radius, never mirror the winding or rotate any scenery.
export function bakeCyclones() {
  const size = 1152,
    width = 2048,
    height = width / 2;
  const data = new Uint8ClampedArray(size * size * 4);
  const angles = [0, 6, 4, -4, 2, -2, 3, -3, 5, -5, 1, -1].map((n) => [
    Math.cos((n * Math.PI) / 6),
    Math.sin((n * Math.PI) / 6),
  ]);
  for (const [row, eye] of cyclones.entries()) {
    const file = row ? 'regions/2-1' : 'surfaces/2';
    const pixels = execFileSync(
      'dwebp',
      ['public/assets/' + file + '.webp', '-quiet', '-resize', String(width), String(height), '-ppm', '-o', '-'],
      { maxBuffer: width * height * 4 }
    ).subarray(-3 * width * height);
    // Keep the low banks of cumulus and sunbeams on the horizon. Soften
    // the source boundary separately from the crisp destination skyline.
    const edge = Float32Array.from({ length: width }, (_, i) => {
      const u = (i + 0.5) / width;
      const bank = row
        ? 0.47 - 0.26 * smooth(clamp((Math.abs(u - 0.5) - 0.12) / 0.27))
        : 0.301 - 0.094 * smooth(clamp((Math.abs(u - 0.455) - 0.08) / 0.19));
      return Math.min(bank, ...[-0.035, 0, 0.035].map((dx) => iceEdge(row, u + dx) - 0.016));
    });
    for (let j = 0; j < size / 2; j++)
      for (let i = 0; i < size; i++) {
        const u = ((i + 0.5) * 2) / size - 1,
          v = ((j + 0.5) * 4) / size - 1;
        const out = (((row * size) / 2 + j) * size + i) * 4;
        data[out + 3] = 255;
        if (u * u + v * v > 1.02) continue;
        let red = 0,
          green = 0,
          blue = 0,
          remaining = 1;
        for (const [cos, sin] of angles) {
          const x = Math.floor((eye.x + eye.width * (u * cos - v * sin)) * width);
          const y = eye.y + eye.height * (u * sin + v * cos);
          const blend = smooth(clamp(Math.min(y, edge[x] - y) / 0.084));
          if (!blend) continue;
          const at = (Math.floor(y * height) * width + x) * 3;
          const weight = blend * remaining;
          red += pixels[at] * weight;
          green += pixels[at + 1] * weight;
          blue += pixels[at + 2] * weight;
          remaining -= weight;
          if (!remaining) break;
        }
        if (remaining >= 1) throw Error('Uncovered storm sector ' + [row, u, v]);
        data[out] = red / (1 - remaining);
        data[out + 1] = green / (1 - remaining);
        data[out + 2] = blue / (1 - remaining);
      }
  }
  writeWebP('cyclones', size, size, new Uint8Array(data.buffer), [], 'regions');
}
