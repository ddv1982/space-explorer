import { SmoothStep } from './math';
import { circumference, westEdge, extent, offsetTo } from '@/systems/exploration/survey';
import type Phaser from 'phaser';
import { terrain as surfaceHeight } from '@/systems/exploration/terrain';
import { outcrop, type Surface } from '@/config/surfaces';
import { createSeededRandom } from '@/utils/seededRandom';
import { mixColor } from '@/utils/colorUtils';
type World = Phaser.GameObjects.World3D;
const smooth = (t: number) => SmoothStep(t, 0, 1);
const frequencies = [72, 170, 355].map((n) => (n * 2 * Math.PI) / circumference);
// The centre lane and foundations use the same height as the physics sampler.
// Only the shoulders change with depth. One World3D unit is 100 game pixels.
function terrain(surface: Surface, x: number, d: number, y = surfaceHeight(surface, x)) {
  if (Math.abs(d) < 42) return y;
  const n = frequencies.reduce(
    (s, f, i) =>
      s +
      (Math.sin(x * f + 2 * i + Math.sin(d * f * 1.6)) *
        Math.cos(d * f * 1.2 - x * ((46 * 2 * Math.PI) / circumference)) *
        17) /
        (i + 1),
    0
  );
  const shore = smooth((-d - 33) / 116);
  const rim = smooth((d - 57) / 68);

  return (
    y + n * (0.87 * rim + shore) - Math.max(0, d - 102) * 0.53 - Math.max(0, -d - 73) * 0.29 + Math.sin(d * 0.06) * 0.35
  );
}
export const CHUNK_SPAN = 2048;
const CHUNK_STEP = 16;
const turn = (Math.PI * 2) / circumference;
const DEPTHS = [
  -180, -148, -118, -92, -68, -48, -36, -24, 0, 24, 36, 48, 64, 82, 102, 128, 158, 196, 244, 304, 384, 496,
];

function strip(world: World, surface: Surface, start: number) {
  const { palette, grain, cuts, pitch } = surface.strata;
  const v = [],
    uv = [],
    tri = [],
    color = [];
  const columns = CHUNK_SPAN / CHUNK_STEP;
  const half = CHUNK_SPAN * 0.5;
  const rng = createSeededRandom('cliff' + start);
  const heights = Array.from({ length: columns + 1 }, (_, i) => surfaceHeight(surface, start + i * CHUNK_STEP));
  for (let row = 0; row < DEPTHS.length; row++) {
    const d = DEPTHS[row];
    const verge = Math.abs(d);
    const vOffset = d / 1940 + Math.max(0, d - 82) / 880;
    for (let i = 0; i <= columns; i++) {
      const local = i * CHUNK_STEP;
      const x = start + local,
        y = terrain(surface, x, d, heights[i]);
      const fold = Math.sin(x * frequencies[0]);
      const grit = cuts ? fold * 4 : (rng() - 0.5) * 8;
      v.push((local - half) * 0.01, y * 0.01, d * 0.01);
      // A periodic offset breaks up repeating ledges without seams at strip edges or wrap.
      // Increase texel density on the exposed banks, leaving the foreshortened road calm.
      uv.push(
        (grain * x) / circumference,
        cuts ? vOffset * 2.4 - y / 1140 + fold * 0.009 : vOffset - y / 390 + fold * 0.036
      );
      const band =
        verge < 24 ? 0 : verge < 35 + grit ? 1 : verge < 68 + grit ? 2 : verge < 95 ? 3 : d > 241 ? 6 : d > 145 ? 5 : 4;
      // Short, steep faults at the fjord. Long slanting beds in the
      // desert. Integer cycles close both the material and the scatter.
      const vein =
        cuts && verge > 42 && verge < 240
          ? SmoothStep(Math.cos(x * turn * cuts + d * pitch + fold * 0.44), 0.62, 1)
          : 0;
      color.push(vein ? mixColor(palette[band], palette[7], vein * 0.64) : palette[band]);
      const a = v.length / 3 - 1,
        b = a - columns - 1;
      if (row && i) tri.push(b - 1, a - 1, b, b, a - 1, a);
    }
  }
  const geo = world.createGeometry('coast' + start, v, uv, tri, undefined, color);
  return world.addMesh((start + half) * 0.01, 0, 0, geo, 'surface-basalt').setTextureRepeat(2);
}
export function buildTerrain(world: World, surface: Surface, pads: number[]) {
  const height = (x: number, d: number) => terrain(surface, x, d);
  const rand = createSeededRandom(surface.title + ' rim');
  const { palette, spread, rise, gaps, cuts, wet } = surface.strata;
  const { vertices, uv, indices, bands } = outcrop;
  const geometry = world.createGeometry(
    'salt',
    vertices,
    uv,
    indices,
    undefined,
    bands.map((i) => palette[i])
  );
  // Each object belongs to one strip. Move the far strip to the other side
  // only when the camera enters the next one. Never rebuild a mesh on a lap.
  const chunks = Array.from({ length: circumference / CHUNK_SPAN }, (_, i) => ({
    center: westEdge + (i + 0.5) * CHUNK_SPAN,
    shift: 0,
    meshes: [] as Phaser.GameObjects.Mesh3D[],
  }));
  function attach(x: number, mesh: Phaser.GameObjects.Mesh3D) {
    chunks[Math.floor((x - westEdge) / CHUNK_SPAN)].meshes.push(mesh);
  }
  for (let x = westEdge; x < extent; x += CHUNK_SPAN) {
    const road = strip(world, surface, x);
    attach(x, road);
    if (wet) road.setReflection(0.085);
  }
  function rock(x: number, d: number, size: number) {
    if (cuts) size = Math.min(size, (Math.abs(d) - 42) * 0.5);
    const y = Math.min(height(x, d), height(x - size * 0.55, d), height(x + size * 0.55, d));
    const mesh = world
      .addMesh(x * 0.01, (y - 2) * 0.01, d * 0.01, geometry, 'surface-basalt')
      .setScale(size * 0.013 * spread, size * 0.008 * rise * (0.45 + rand() * 0.8), size * 0.01)
      .setRotation(0, rand() * (cuts ? 0.36 : 6.28), (rand() * 0.51 - 0.255) * rise);
    attach(x, mesh);
  }
  for (let i = 0; i < 980; i++) {
    const x = westEdge + rand() * circumference;
    const front = rand() > 0.51;
    const d = (front ? 1 : -1) * (48 + rand() * 106);
    if (cuts && (Math.abs(d) < 70 || Math.cos(x * turn * cuts) < gaps)) continue;
    if (pads.some((s) => Math.abs(offsetTo(x, s)) < 166)) continue;
    rock(x, d, 3 + rand() ** 3 * (front ? Math.max(9, (d - 32) * 0.3) : 49));
  }
  return chunks;
}
