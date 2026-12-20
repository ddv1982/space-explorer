/// <reference types="bun" />
import { surfaces } from '../src/config/surfaces';
import { clamp, writeWebP } from './worldBake';
import { brushes, width, height } from './surfaceMotion/brushes';
import { landscapes } from './surfaceMotion/landscapes';
import { bakeCyclones } from './surfaceMotion/cyclones';
import { atmosphere } from './surfaceMotion/atmosphere';
const shores: Float32Array[] = [];

for (const [i, world] of surfaces.entries()) {
  const pixels = new Uint8Array(width * 2 * height * 3 * 4);
  landscapes[world.event].forEach((paint, region) => {
    const brush = brushes();
    paint(brush);
    shores.push(brush.shore);
    for (let j = 0; j < height * width; j++) {
      const at = ((height * region + Math.floor(j / width)) * width * 2 + (j % width)) * 4;
      for (let k = 0; k < 3; k++) {
        pixels[at + k] = 128 + 2 * Math.round(63 * Math.max(-1, Math.min(1, brush.values[j * 6 + k])));
        pixels[at + width * 4 + k] = Math.round(255 * clamp(brush.values[j * 6 + k + 3]));
      }
      pixels[at + 3] = pixels[at + width * 4 + 3] = 255;
    }
  });
  writeWebP('flow-' + (i + 1), width * 2, height * 3, pixels, ['-lossless'], 'regions');
}
atmosphere(shores);
bakeCyclones();
