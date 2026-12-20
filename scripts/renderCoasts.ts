// Offline detail pass. The original, uncompressed paintings are supplied as a
// JSON map of "level-region" to PNG. Reuse the motion artist's exact masks so
// the new relief travels with its parent surface, including during a dissolve.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import catalogue from '../assets/source/surfaces/coasts.json';
import { surfaces } from '../src/config/surfaces';
import { brushes } from './surfaceMotion/brushes';
import { landscapes } from './surfaceMotion/landscapes';
import { clamp, noise, smooth } from './worldBake';

const width = 4096;
const height = width / 2;

function bake(file: string, name: string) {
  const grotto = name === 'grotto';
  const [level, region] = grotto ? [1, 0] : name.split('-').map(Number);
  const { event } = surfaces[level - 1];
  const mask = brushes();
  if (grotto) mask.sea(194);
  else landscapes[event][region](mask);
  const city = ['clock', 'windows', 'sails', 'dawn', 'gravity'].includes(event);
  const grove = !grotto && ['garden', 'shoal', 'nursery'].includes(event);
  const crystal = grotto || ['choir', 'leviathan', 'migration'].includes(event);
  const rgb = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-vf', 'scale=4096:2048:flags=spline', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
    { maxBuffer: width * height * 4 }
  );
  if (rgb.length !== width * height * 3) throw new Error(file);
  const light = new Uint8Array(width * height);
  for (let i = 0; i < light.length; i++) light[i] = (rgb[3 * i] + 2 * rgb[3 * i + 1] + rgb[3 * i + 2]) / 4;
  // Confine marks to existing texture. Smooth clouds and open negative space
  // stay smooth. Follow the local light gradient along cut stone and metal.
  for (let y = 5; y < height - 5; y++)
    for (let x = 5; x < width - 5; x++) {
      const i = y * width + x;
      const dx = light[i + 4] - light[i - 4],
        dy = light[i + 4 * width] - light[i - 4 * width];
      const contrast = Math.abs(dx) + Math.abs(dy);
      if (contrast < 5) continue;
      const j = ((y >> 3) * 512 + (x >> 3)) * 6;
      const flow = mask.values[j + 3];
      const sea = clamp(-mask.values[j + 2]);
      const texture = smooth(clamp((contrast - 5) / 48));
      const u = x + level * 87,
        v = y + region * 173;
      const fleck = noise(u * 0.59, v * 0.56);
      const seam = noise(u * 0.067, v * 0.073);
      let mark: number;
      if (city) {
        // Fine courses in the masonry, with narrow lit bays on emissive facades.
        const course = Math.floor((v + seam * 1.6) / 6);
        const bay = (u + course * 13) % 9;
        const window = bay < 3 && v % 6 < 3 && noise(Math.floor(u / 9), course) > 0.36;
        mark = (window ? 24 + 32 * clamp(mask.values[j + 2]) : bay === 4 ? -8 : 0) + fleck * 5;
      } else if (grove) {
        const leaf = noise(u * 0.26 + seam, v * 0.38 + u * 0.14);
        mark = leaf * 10 + fleck * 7 + (leaf > 0.57 && dy < 0 ? 13 : 0);
      } else if (crystal) {
        const facet = noise(u * 0.38 + v * 0.17, v * 0.042);
        mark = (facet > 0.62 ? 19 : facet * 8) + fleck * 4;
      } else {
        mark = noise(u * 0.054, v * 0.39 + seam * 5) * 11 + fleck * 6;
      }
      const ripple = noise(u * 0.052, v * 0.67 + seam) * 14;
      const thread = noise(u * 0.48 + seam, v * 0.036) * 19;
      const material = mark + (ripple - mark) * sea;
      const detail = (material + (thread - material) * flow) * texture;
      const glint = clamp((light[i] - 115) / 120) * Math.max(0, detail);
      for (let k = 0; k < 3; k++) {
        const n = 3 * i + k;
        rgb[n] = Math.round(255 * clamp((rgb[n] + detail + glint * (k === 2 ? 0.18 : 0.08)) / 255));
      }
    }
  const output = 'public/assets/hd/' + name + '.webp';
  const input = Buffer.concat([Buffer.from('P6\n4096 2048\n255\n'), rgb]);
  execFileSync('cwebp', ['-quiet', '-m', '5', '-q', '90', '-o', output, '--', '-'], { input });
  console.log(name, Bun.file(output).size);
}
const sources: Record<string, string> = await Bun.file(process.argv[2]).json();
mkdirSync('public/assets/hd', { recursive: true });
for (const [id, file] of Object.entries(sources)) {
  if (process.argv.length > 3 && !process.argv.slice(3).includes(id)) continue;
  if (
    !Object.prototype.hasOwnProperty.call(catalogue, id) ||
    createHash('sha256').update(readFileSync(file)).digest('hex') !== catalogue[id as keyof typeof catalogue].original
  )
    throw new Error('Unrecognised source for ' + id);
  bake(file, id);
}
