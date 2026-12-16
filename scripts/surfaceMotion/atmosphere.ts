import { surfaces, type Surface } from '../../src/config/surfaces';
import { createSeededRandom } from '../../src/utils/seededRandom';
import { clamp, field, mix, smooth, writeWebP } from '../worldBake';

// Highest solid silhouette at 20 px intervals on a 360 × 180 proof. Slopes
// occlude the moving sky. Keep open air at the centre of arches and bridges.
type Profile = [number[], number[], number[]];
// prettier-ignore
const skyline: Record<Surface['event'], Profile> = {
  shoal: [
    [12,22,32,40,58,66,79,85,80,74,63,78,81,87,86,83,84,86,85],
    [64,73,71,76,80,76,66,65,56,47,44,41,31,31,18,19,10,5,0],
    [77,78,72,76,60,54,30,44,34,27,40,51,61,73,71,75,73,82,80]],
  leviathan: [
    [54,58,57,72,75,73,78,72,61,55,61,54,52,36,26,16,12,8,2],
    [69,70,78,82,86,92,95,96,98,97,96,96,93,85,81,77,73,71,69],
    [0,0,0,0,0,26,41,55,47,38,44,54,44,40,21,0,0,0,0]],
  embers: [
    [70,69,66,74,76,78,76,66,64,70,68,61,68,74,76,79,71,69,70],
    [69,71,77,71,76,73,69,60,52,51,50,59,64,72,72,66,55,75,66],
    [23,31,34,48,53,37,41,45,33,38,39,47,61,75,71,58,48,44,47]],
  clock: [
    [69,73,72,67,75,55,35,23,16,9,13,22,39,63,71,72,71,64,68],
    [36,46,53,62,70,70,52,42,37,8,24,44,61,68,70,60,45,41,43],
    [23,46,62,65,72,68,63,44,36,34,31,45,58,67,73,67,48,41,39]],
  nursery: [
    [0,0,0,0,14,24,18,14,21,32,24,14,9,17,60,48,40,37,32],
    [66,62,70,77,70,76,66,57,47,37,29,30,28,69,71,64,58,44,34],
    [0,0,0,21,55,65,51,43,33,25,24,32,49,60,68,64,44,35,31]],
  beacon: [
    [89,92,84,83,82,78,72,61,56,47,37,32,31,40,73,80,77,84,85],
    [86,91,94,96,95,94,82,73,64,61,63,68,62,55,52,48,44,40,39],
    [61,24,62,66,80,84,80,70,66,36,58,69,83,83,78,68,55,40,30]],
  choir: [
    [41,52,50,42,58,62,77,78,76,69,38,76,85,86,79,62,55,49,38],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [73,63,73,85,84,86,89,87,86,89,85,90,81,80,74,68,73,67,61]],
  windows: [
    [0,0,0,12,26,33,52,56,59,42,57,55,47,31,29,20,7,0,0],
    [24,43,57,69,71,77,76,57,45,40,9,44,64,74,76,65,61,47,36],
    [0,14,24,36,47,57,46,46,33,42,29,51,75,74,68,65,45,50,43]],
  sails: [
    [60,45,19,42,58,54,8,47,53,50,61,45,47,79,78,87,83,78,75],
    [69,60,67,78,58,38,25,30,16,12,5,26,25,40,67,56,67,55,60],
    [0,24,22,41,53,49,53,38,19,30,27,37,45,38,52,78,65,38,31]],
  gravity: [
    [85,86,86,92,89,108,109,91,84,82,86,97,95,110,87,87,76,80,70],
    [51,66,85,93,102,97,100,75,57,10,52,77,87,103,91,93,78,55,60],
    [71,103,107,93,86,85,101,93,101,106,108,104,96,101,98,106,87,85,72]],
  garden: [
    [17,22,40,55,59,69,57,46,36,23,34,41,68,76,71,56,55,66,57],
    [24,33,44,47,62,63,49,40,31,26,42,49,66,65,58,58,40,30,23],
    [26,35,58,60,56,45,35,42,59,71,75,86,86,85,76,72,68,62,61]],
  suns: [
    [68,75,65,68,61,38,12,60,73,80,80,81,85,80,68,58,42,72,81],
    [67,50,65,59,70,74,68,54,39,33,23,52,64,89,91,83,75,67,53],
    [75,73,78,77,74,73,76,62,60,32,64,72,78,78,69,65,77,75,73]],
  migration: [
    [45,58,75,74,47,54,60,66,76,80,95,94,89,83,76,73,66,61,51],
    [85,81,89,93,93,98,84,72,64,47,53,66,85,96,91,93,80,70,66],
    [75,80,75,69,59,51,43,40,39,26,20,38,60,57,74,75,64,57,64]],
  dawn: [
    [14,39,47,61,74,71,61,33,29,68,41,27,57,74,68,60,49,37,19],
    [33,37,52,64,48,56,44,32,22,15,28,49,68,69,69,56,61,31,34],
    [60,77,81,85,86,92,91,84,88,91,81,89,92,87,84,80,70,73,62]],
};

// Major light sources in the same proof coordinates, including both suns.
const lights: Record<Surface['event'], [number[], number[], number[]]> = {
  shoal: [[205], [221], [180]],
  leviathan: [[165], [180], [180]],
  embers: [[181], [177], [182]],
  clock: [[184], [184], [180]],
  nursery: [[159], [202], [188]],
  beacon: [[80], [81], [193]],
  choir: [[195], [195], [190]],
  windows: [[180], [191], [180]],
  sails: [[196], [180], [180, 305]],
  gravity: [[183], [202], [180]],
  garden: [[182], [184], [244]],
  suns: [
    [177, 204],
    [223, 243],
    [148, 212],
  ],
  migration: [[190], [189], [180]],
  dawn: [[180], [181], [180]],
};

// A toroidal field keeps the two independently advected cloud decks seamless.
function periodic(x: number, y: number, frequency: number) {
  const at = (u: number, v: number) => field(u * frequency, v * frequency * 0.5);
  return mix(mix(at(x, y), at(x - 1, y), smooth(x)), mix(at(x, y - 1), at(x - 1, y - 1), smooth(x)), smooth(y));
}

export function atmosphere(shores: Float32Array[]) {
  const random = createSeededRandom('wind');
  const pixels = new Uint8ClampedArray(512 * 312 * 4);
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
    for (const [i, world] of surfaces.entries()) {
      skyline[world.event].forEach((heights, region) => {
        const column = u * (heights.length - 1);
        const index = Math.min(heights.length - 2, Math.floor(column));
        const height = mix(heights[index], heights[index + 1], column - index);
        const row = 3 * i + region;
        const beams = lights[world.event][region].reduce((sum, source) => {
          const dx = (u * 360 - source) / 5;
          return sum + 1 / (1 + dx * dx);
        }, 0);
        put(x, 256 + row, height / 180, shores[row][x], beams);
      });
      const v = (i + 0.5) / surfaces.length;
      const ridge = periodic(u, v, 11);
      const rock = periodic(u, v, 47);
      put(x, 298 + i, clamp(0.42 + ridge * 0.7), 0.5 + rock * 0.54, random());
    }
  }
  writeWebP('atmosphere', 512, 312, new Uint8Array(pixels.buffer), ['-lossless'], 'regions');
}
