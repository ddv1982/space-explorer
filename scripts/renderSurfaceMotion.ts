/// <reference types="bun" />
import { surfaces } from '../src/config/surfaces';
import { clamp, smooth, writeWebP } from './worldBake';

// Paint velocity (RG), ripples (negative B) and emissive light (positive B)
// over the 2:1 plate. Author in a 434 × 217 reference space. The GPU samples
// the same crop for art and flow, including on narrow portrait screens.
function sample(event: (typeof surfaces)[number]['event'], x: number, y: number) {
  let dx = 0,
    dy = 0,
    light = 0;
  const spot = (u: number, v: number, w: number, h: number) =>
    smooth(clamp(1 - ((x - u) / w) ** 2 - ((y - v) / h) ** 2));
  function drift(u: number, v: number, w: number, h: number, vx: number, vy: number, glow = 0) {
    const a = spot(u, v, w, h);
    dx += vx * a;
    dy += vy * a;
    light += glow * a;
  }
  function falls(u: number, top: number, bottom: number, width: number) {
    const a =
      smooth(clamp((y - top) / 4)) * smooth(clamp((bottom - y) / 6)) * smooth(clamp(1 - Math.abs(x - u) / width));
    dy += a;
    light += 0.73 * a + 0.4 * spot(u, bottom - 2, width * 1.6, 6);
  }
  function sea(y0: number) {
    light -= smooth(clamp((y - y0) / 13));
  }
  function spiral(u: number, v: number, w: number, h: number) {
    drift(u, v, w, h, ((y - v) * 3) / h, ((u - x) * 0.85) / w, 0.64);
  }
  switch (event) {
    case 'shoal':
      sea(119 + Math.max(0, 132 - x) * 0.08);
      drift(148, 35, 194, 44, 0.68, -0.11, 0.75);
      drift(292, 40, 120, 33, 0.52, 0.15, 0.61);
      for (const u of [81, 87, 92, 98, 102]) falls(u, 92, 126, 4);
      for (const u of [202, 210, 217, 225]) falls(u, 102, 118, 3);
      falls(248, 70, 91, 2);
      break;
    case 'leviathan':
      sea(112);
      spiral(191, 40, 107, 39);
      for (const u of [252, 257, 286, 293, 366, 404]) falls(u, u > 350 ? 27 : 74, u > 350 ? 65 : 108, 4);
      break;
    case 'embers':
      drift(254, 25, 100, 49, 0.33, -0.83, 0.43);
      drift(220, 67, 61, 24, 0, -0.7, 1);
      for (const [u, v, w, h, sign] of [
        [213, 90, 25, 14, -1],
        [249, 106, 38, 12, 1],
        [176, 104, 34, 10, -1],
        [235, 124, 27, 13, -1],
        [111, 120, 56, 17, -1],
        [276, 134, 54, 9, 1],
      ])
        drift(u, v, w, h, 0.49 * sign, 0.28, 1);
      drift(308, 54, 49, 32, 0, 0, 0.92);
      break;
    case 'clock':
      spiral(224, 83, 27, 27);
      for (const u of [57, 139, 220, 314, 415]) drift(u, 138, 84, 38, 0.85, -0.13);
      drift(212, 91, 216, 8, 0, 0, 0.89);
      break;
    case 'nursery':
      sea(128);
      for (const [u, v, h] of [
        [33, 38, 90],
        [101, 64, 100],
        [245, 21, 62],
        [253, 20, 61],
        [286, 19, 58],
        [399, 76, 121],
        [407, 43, 82],
      ])
        falls(u, v, h, 5);
      drift(158, 45, 91, 40, 0.21, 0.08, 0.51);
      drift(172, 115, 68, 16, 0.22, 0, 0.45);
      break;
    case 'beacon':
      drift(216, 139, 255, 36, 1, -0.12);
      drift(101, 117, 75, 15, 0.74, 0.1, 0.54);
      drift(277, 85, 36, 30, 0, 0, 1);
      drift(71, 39, 76, 62, 0.64, -0.1);
      break;
    case 'choir':
      for (const u of [53, 147, 229, 331, 396])
        drift(u, u === 229 ? 91 : 110, u === 229 ? 37 : 16, u === 229 ? 41 : 22, 0, 0, 1);
      drift(194, 133, 190, 20, 0.62, -0.09, 0.21);
      drift(361, 41, 71, 40, -0.31, 0.1, 0.25);
      break;
    case 'windows':
      spiral(217, 28, 47, 38);
      for (const u of [41, 376]) drift(u, 129, 84, 58, 0.69, -0.21);
      drift(212, 96, 212, 59, 0, 0, 0.92);
      light -= spot(210, 144, 71, 25);
      break;
    case 'sails':
      drift(287, 39, 129, 48, 0, 0, 1);
      drift(199, 114, 169, 33, 0, 0, 0.88);
      drift(367, 58, 86, 39, -0.54, -0.11);
      drift(47, 102, 71, 39, 0.2, -0.54);
      break;
    case 'gravity':
      spiral(218, 53, 64, 53);
      drift(217, 59, 229, 12, 0.48, 0, 0.43);
      drift(210, 131, 186, 29, -0.58, -0.16, 0.33);
      break;
    case 'garden':
      for (const [u, v, h, w] of [
        [75, 127, 162, 5],
        [147, 92, 126, 4],
        [214, 89, 145, 4],
        [221, 88, 157, 6],
        [228, 89, 134, 4],
        [267, 116, 146, 3],
        [369, 110, 147, 6],
        [416, 98, 135, 4],
      ])
        falls(u, v, h, w);
      drift(217, 167, 235, 42, 0.78, -0.13);
      drift(75, 19, 125, 34, 0.5, 0.08, 0.38);
      break;
    case 'suns':
      sea(104);
      drift(149, 66, 35, 48, 0, 0, 0.84);
      drift(293, 43, 126, 49, 0.66, -0.16, 0.2);
      break;
    case 'migration':
      drift(218, 136, 283, 41, 0.93, -0.2, 0.65);
      drift(42, 27, 85, 39, 0.69, -0.29);
      drift(257, 29, 79, 30, 0, 0, 0.93);
      for (const u of [73, 148, 242, 391]) falls(u, 100, 132, 5);
      break;
    case 'dawn':
      drift(215, 112, 251, 26, 0.77, -0.08, 0.64);
      drift(217, 80, 74, 45, 0, 0, 1);
      drift(71, 73, 78, 33, 0, 0, 0.8);
      drift(367, 71, 77, 34, 0, 0, 0.8);
      break;
  }
  return [dx, dy, light].map((v) => 128 + Math.round(Math.max(-1, Math.min(1, v)) * 63) * 2);
}

for (const [i, world] of surfaces.entries()) {
  const w = 512,
    h = 256,
    pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = sample(world.event, ((x + 0.5) * 434) / w, ((y + 0.5) * 217) / h);
      pixels.set([r, g, b, 255], (y * w + x) * 4);
    }
  writeWebP('flow-' + (i + 1), w, h, pixels, ['-lossless'], 'surfaces');
}
