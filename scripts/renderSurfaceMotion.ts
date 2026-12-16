/// <reference types="bun" />
import { createSeededRandom } from '../src/utils/seededRandom';
import { field, mix, smooth, writeWebP } from './worldBake';

// A toroidal field keeps the two independently advected cloud decks seamless.
function periodic(x: number, y: number, frequency: number) {
  const at = (u: number, v: number) => field(u * frequency, v * frequency * 0.5);
  return mix(mix(at(x, y), at(x - 1, y), smooth(x)), mix(at(x, y - 1), at(x - 1, y - 1), smooth(x)), smooth(y));
}

function atmosphere() {
  const random = createSeededRandom('wind');
  const pixels = new Uint8ClampedArray(512 * 256 * 4);
  function put(x: number, y: number, r: number, g: number, b: number) {
    pixels.set([r * 255, g * 255, b * 255, 255], (y * 512 + x) * 4);
  }
  for (let x = 0; x < 512; x++) {
    const u = x / 511;
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      put(
        x,
        y,
        0.5 + 0.55 * periodic(u, v, 8),
        0.5 + 0.5 * periodic(u, v, 23),
        random() < 0.006 ? 0.4 + 0.6 * random() : 0
      );
    }
  }
  writeWebP('turbulence', 512, 256, new Uint8Array(pixels.buffer), ['-lossless'], 'regions');
}
atmosphere();
