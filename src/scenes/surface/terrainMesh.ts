import { SmoothStep } from './math';
import { circumference, westEdge, extent, offsetTo } from '@/systems/exploration/survey';
import type Phaser from 'phaser';
import type { Rover } from '@/systems/exploration/rover';
import { terrain as surfaceHeight } from '@/systems/exploration/terrain';
import { outcrop, type Surface } from '@/config/surfaces';
import { createSeededRandom } from '@/utils/seededRandom';
import { mixColor } from '@/utils/colorUtils';
import { GROUND_TILES, LIP, sheetRow } from '@/config/groundLayout';
type World = Phaser.GameObjects.World3D;
const smooth = (t: number) => SmoothStep(t, 0, 1);
const frequencies = [72, 170, 355].map((n) => (n * 2 * Math.PI) / circumference);
// The centre lane and foundations use the same height as the physics sampler.
// Only the shoulders change with depth. One World3D unit is 100 game pixels.
// A painted bank breaks off at the lip, so its beds face the lens.
function terrain(surface: Surface, x: number, d: number, painted: boolean, y = surfaceHeight(surface, x)) {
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
    y +
    n * (0.87 * rim + shore) -
    Math.max(0, d - 102) * 0.53 -
    Math.max(0, -d - 73) * 0.29 +
    Math.sin(d * 0.06) * 0.35 -
    (painted ? 34 * smooth((d - LIP + 2) / 40) : 0)
  );
}
/** The lens over the road: half its view, and how far it looks down. */
export const lensHalf = 0.292,
  lensPitch = 0.236;
export const CHUNK_SPAN = 2048;
export const BUCKET_SPAN = 256;
const BUCKET_COUNT = circumference / BUCKET_SPAN;

export function bucketAt(x: number) {
  const offset = x - westEdge;
  const wrapped = ((offset % circumference) + circumference) % circumference;
  return Math.min(BUCKET_COUNT - 1, Math.floor(wrapped / BUCKET_SPAN));
}

const turn = (Math.PI * 2) / circumference;
// Continue the near bank below the frame, including an uphill portrait
// view from the gantry. The extra row shares the strip and its material.
const DEPTHS = [
  -180, -148, -118, -92, -68, -48, -36, -24, 0, 24, 36, 48, 64, 82, 102, 128, 158, 196, 244, 304, 384, 496, 1580,
];

/**
 * The top of the land that you see at each place along the road: the road itself, or the bank behind it. It takes and
 * gives places in the projection that the drawn ground returns, which is exact at the rover only. From there it finds
 * the lens back, because the bank is further away: it is smaller, and shifted towards the middle of the picture.
 */
export function skyline(rover: Rover, left: number, base: number, z: number, w: number, h: number) {
  const sin = Math.sin(lensPitch),
    cos = Math.cos(lensPitch),
    open = 2 * Math.tan(lensHalf);
  const at = surfaceHeight(rover.world, rover.x),
    above = ((h / 2 - base) / z + at) / cos,
    centre = at - above,
    zoom = z / (1 + (z * above * sin * open) / h),
    away = h / (zoom * open),
    middle = left + w / 2 / z;
  return (x: number) => {
    const aside = ((x - middle) * z) / zoom;
    let top = -Infinity,
      height = rover.surface(x);
    for (const d of DEPTHS) {
      if (d > 0) break;
      let far = 1;
      // Its depth depends a little on its height, so the second look is the exact one.
      for (let look = 0; look < 2; look++) {
        far = 1 + (-d * cos - (height - centre) * sin) / away;
        const place = middle + aside * far;
        height = d > -42 ? rover.surface(place) : terrain(rover.world, place, d, true);
      }
      top = Math.max(top, (((height - centre) * cos - d * sin) / far) * zoom);
    }
    return (base - h / 2 + top) / z;
  };
}

function strip(
  world: World,
  surface: Surface,
  start: number,
  step: number,
  painted: boolean,
  minRoad: Float32Array,
  maxTop: Float32Array
) {
  const { palette, grain, cuts, pitch } = surface.strata;
  const v: number[] = [],
    uv = [],
    tri = [],
    color = [];
  const columns = CHUNK_SPAN / step;
  const half = CHUNK_SPAN * 0.5;
  const heights = Array.from({ length: columns + 1 }, (_, i) => surfaceHeight(surface, start + i * step));
  for (let row = 0; row < DEPTHS.length; row++) {
    const d = DEPTHS[row];
    const verge = Math.abs(d);
    const vOffset = d / 1940 + Math.max(0, d - 82) / 880;
    for (let i = 0; i <= columns; i++) {
      const local = i * step;
      const x = start + local,
        y = terrain(surface, x, d, painted, heights[i]);
      const y3d = y * 0.01;
      const bucket = bucketAt(x);
      if (y3d > maxTop[bucket]) maxTop[bucket] = y3d;
      if (d === 0 && y3d < minRoad[bucket]) minRoad[bucket] = y3d;
      const fold = Math.sin(x * frequencies[0]);
      const grit = fold * 4;
      v.push((local - half) * 0.01, y3d, d * 0.01);
      const a = v.length / 3 - 1,
        b = a - columns - 1;
      if (row && i) tri.push(b - 1, a - 1, b, b, a - 1, a);
      if (painted) {
        // The sheet carries the colour. Broad, slow shades keep its repeats apart.
        uv.push(((x - westEdge) * GROUND_TILES) / circumference, sheetRow(d));
        const shade = 0.9 + 0.1 * Math.sin(x * turn * 5 + d * 0.011) * Math.cos(x * turn * 9 - d * 0.007);
        color.push(mixColor(0, 0xffffff, shade));
        continue;
      }
      // A periodic offset breaks up repeating ledges without seams at strip edges or wrap.
      // Increase texel density on the exposed banks, leaving the foreshortened road calm.
      uv.push((grain * x) / circumference, vOffset * 2.4 - y / 1140 + fold * 0.009);
      const band =
        verge < 24 ? 0 : verge < 35 + grit ? 1 : verge < 68 + grit ? 2 : verge < 95 ? 3 : d > 241 ? 6 : d > 145 ? 5 : 4;
      // Short, steep faults at the fjord. Long slanting beds in the
      // desert. Integer cycles close both the material and the scatter.
      const vein =
        verge > 42 && verge < 240 ? SmoothStep(Math.cos(x * turn * cuts + d * pitch + fold * 0.44), 0.62, 1) : 0;
      const base = verge < 36 ? mixColor(palette[band], palette[2], 0.18) : palette[band];
      color.push(vein ? mixColor(base, palette[7], vein * 0.48) : base);
    }
  }
  // Phaser averages only triangles in this mesh. Sample through each cut so
  // both copies of a boundary vertex catch the sun at the same angle.
  const normals = [];
  const stride = (columns + 1) * 3;
  for (let row = 0; row < DEPTHS.length; row++) {
    const back = row ? stride : 0;
    const front = row === DEPTHS.length - 1 ? 0 : stride;
    const d = DEPTHS[row];
    const west = terrain(surface, start - step, d, painted) * 0.01;
    const east = terrain(surface, start + CHUNK_SPAN + step, d, painted) * 0.01;
    for (let i = 0; i <= columns; i++) {
      const j = row * stride + i * 3;
      const dx = ((i ? v[j - 2] : west) - (i < columns ? v[j + 4] : east)) / (step * 0.02);
      const dz = (v[j - back + 1] - v[j + front + 1]) / (v[j + front + 2] - v[j - back + 2]);
      const scale = 1 / Math.hypot(dx, 1, dz);
      normals.push(dx * scale, scale, dz * scale);
    }
  }
  const geo = world.createGeometry('coast' + start, v, uv, tri, normals, color);
  const mesh = world.addMesh((start + half) * 0.01, 0, 0, geo, painted ? 'surface-bank' : 'surface-basalt');
  return painted ? mesh : mesh.setTextureRepeat(2);
}
export function buildTerrain(world: World, surface: Surface, pads: number[], fine = false, painted = false) {
  const height = (x: number, d: number) => terrain(surface, x, d, painted);
  const rand = createSeededRandom(surface.title + ' rim');
  const { palette, spread, rise, gaps, cuts, wet } = surface.strata;
  const minRoad = new Float32Array(BUCKET_COUNT).fill(Infinity);
  const maxTop = new Float32Array(BUCKET_COUNT).fill(-Infinity);
  // Each object belongs to one strip. Move the far strip to the other side
  // only when the camera enters the next one. Never rebuild a mesh on a lap.
  const chunks = Array.from({ length: circumference / CHUNK_SPAN }, (_, i) => ({
    center: westEdge + (i + 0.5) * CHUNK_SPAN,
    shift: 0,
    meshes: [] as Phaser.GameObjects.Mesh3D[],
  }));
  function attach(x: number, mesh: Phaser.GameObjects.Mesh3D, top = -Infinity) {
    chunks[Math.floor((x - westEdge) / CHUNK_SPAN)].meshes.push(mesh);
    // The view is cropped to the highest thing in it.
    const b = bucketAt(x);
    if (top > maxTop[b]) maxTop[b] = top;
  }
  for (let x = westEdge; x < extent; x += CHUNK_SPAN) {
    const road = strip(world, surface, x, fine ? 8 : 16, painted, minRoad, maxTop);
    attach(x, road);
    if (wet) road.setReflection(0.085);
  }
  // Painted ground has its own stones. Loose meshes would look dropped onto it.
  if (painted) return { chunks, minRoad, maxTop, height, attach };
  const { vertices, uv, indices, bands } = outcrop;
  const geometry = world.createGeometry(
    'salt',
    vertices,
    uv,
    indices,
    undefined,
    bands.map((i) => palette[i])
  );
  function rock(x: number, d: number, size: number) {
    size = Math.min(size, (Math.abs(d) - 42) * 0.5);
    const y = Math.min(height(x, d), height(x - size * 0.55, d), height(x + size * 0.55, d));
    const sx = size * 0.013 * spread;
    const sy = size * 0.008 * rise * (0.45 + rand() * 0.8);
    const sz = size * 0.01;
    const mesh = world
      .addMesh(x * 0.01, (y - 2) * 0.01, d * 0.01, geometry, 'surface-basalt')
      .setScale(sx, sy, sz)
      .setRotation(0, rand() * 0.36, (rand() * 0.51 - 0.255) * rise);
    attach(x, mesh);
    const peak = (y - 2) * 0.01 + Math.hypot(sx, sy, sz) * 1.2;
    const reach = sx * 120;
    for (let px = x - reach; px <= x + reach; px += BUCKET_SPAN) {
      const b = bucketAt(px);
      if (peak > maxTop[b]) maxTop[b] = peak;
    }
    const right = bucketAt(x + reach);
    if (peak > maxTop[right]) maxTop[right] = peak;
  }
  for (let i = 0; i < 980; i++) {
    const x = westEdge + rand() * circumference;
    const front = rand() > 0.51;
    const d = (front ? 1 : -1) * (48 + rand() * 106);
    if (Math.abs(d) < 70 || Math.cos(x * turn * cuts) < gaps) continue;
    if (pads.some((s) => Math.abs(offsetTo(x, s)) < 166)) continue;
    rock(x, d, 3 + rand() ** 3 * (front ? Math.max(9, (d - 32) * 0.3) : 49));
  }
  return { chunks, minRoad, maxTop, height, attach };
}
