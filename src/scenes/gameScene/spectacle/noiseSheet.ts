import Phaser from 'phaser';
import { createSeededRandom } from '@/utils/seededRandom';

const KEY = 'lowpass-noise';
const SIZE = 256;
/** Noise cells across the sheet. The terrain shader divides by the same number. */
const CELLS = 16;

/** Smooth value noise in red and four octaves of it in green, both repeating without a seam. */
export function paintNoise() {
  const random = createSeededRandom(KEY);
  const lattice = Array.from({ length: CELLS * CELLS }, random);
  const at = (x: number, y: number) => lattice[(y % CELLS) * CELLS + (x % CELLS)];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = fade(x - i),
      v = fade(y - j);
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * u;
    const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
    return top + (low - top) * v;
  };
  const pixels = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const p = (x / SIZE) * CELLS,
        q = (y / SIZE) * CELLS;
      const smoke =
        0.54 * noise(p, q) +
        0.27 * noise(p * 2 + 7, q * 2 + 7) +
        0.13 * noise(p * 4 + 3, q * 4 + 3) +
        0.06 * noise(p * 8 + 5, q * 8 + 5);
      pixels.set([255 * noise(p, q), 255 * smoke, 0, 255], (y * SIZE + x) * 4);
    }
  return pixels;
}

export function noiseSheet(scene: Phaser.Scene) {
  if (!scene.textures.exists(KEY)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    canvas.getContext('2d')?.putImageData(new ImageData(paintNoise(), SIZE), 0, 0);
    scene.textures
      .addImage(KEY, canvas as unknown as HTMLImageElement)
      ?.setWrap(Phaser.Textures.WrapMode.REPEAT, Phaser.Textures.WrapMode.REPEAT);
  }
  return KEY;
}
