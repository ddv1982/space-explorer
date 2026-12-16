import { execFileSync } from 'node:child_process';
import { writeWebP } from '../worldBake';

// Centred differences over a wrapping, downsampled basalt height field.
// The original albedo retains its fine detail when the material is minified.
const w = 512,
  h = 256;
const rgb = execFileSync('dwebp', [
  'public/assets/surfaces/basalt.webp',
  '-quiet',
  '-resize',
  String(w),
  String(h),
  '-ppm',
  '-o',
  '-',
]).subarray(-3 * w * h);
const height = (x: number, y: number) => rgb[3 * (((y + h) % h) * w + ((x + w) % w))] / 128;
const rgba = new Uint8Array(4 * w * h);
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const dx = height(x - 1, y) - height(x + 1, y);
    const dy = height(x, y + 1) - height(x, y - 1);
    const unit = 127 / Math.hypot(dx, dy, 1);
    rgba.set([128 + unit * dx, 128 + unit * dy, 128 + unit, 255], 4 * (y * w + x));
  }
writeWebP('basalt-normal', w, h, rgba, [], 'regions');
