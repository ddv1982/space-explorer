import { circumference, westEdge, extent, offsetTo } from '@/systems/exploration/survey';
import Phaser from 'phaser';
import { terrain as surfaceHeight } from '@/systems/exploration/terrain';
import type { Surface } from '@/config/surfaces';
import { createSeededRandom } from '@/utils/seededRandom';
type World = Phaser.GameObjects.World3D;
const smooth = (t: number) => Phaser.Math.SmoothStep(t, 0, 1);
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
function stoneGeometry(world: World, tint: ReturnType<typeof terrainPalette>) {
  // The cut faces expose the same strata as the cliffs below the road.
  const strata = [tint(110, 0, 180), tint(110, 0, 110), tint(70, 0, 70), tint(32, 0, 32)];
  const v = [],
    uv = [],
    tri = [],
    c = [];
  const sides = 8;
  const rand = createSeededRandom('boulder');
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides;
      const r = [0.65, 0.96, 0.78, 0.42][row] * (0.8 + rand() * 0.36);
      v.push(Math.cos(a) * r, row * 0.44 - 0.38 + rand() * 0.19, Math.sin(a) * r);
      uv.push((Math.cos(a) * r + 1) * 0.5, 0.9 - row * 0.23);
      c.push(strata[row]);
      const a0 = row * sides + i,
        b = row * sides + ((i + 1) % sides);
      if (row > 0) tri.push(a0 - sides, a0, b, b, b - sides, a0 - sides);
      if (row === 3 && i >= 1 && i < sides - 1) tri.push(24, b, a0);
    }
  return world.createGeometry('salt', v, uv, tri, undefined, c);
}
function terrainPalette(surface: Surface) {
  // Blend the local bedrock with the mineral colour once per visit.
  const blend = (a: number, b: number, t: number) => {
    const channel = (shift: number) => Math.round(Phaser.Math.Linear((a >> shift) & 255, (b >> shift) & 255, t));
    return Phaser.Display.Color.GetColor(channel(16), channel(8), channel(0));
  };
  const accent =
    surface.event === 'shoal' || surface.event === 'garden' ? 0x7f9d65 : blend(surface.rock, surface.colour, 0.51);
  const track = blend(0xe4d8c6, accent, 0.37),
    shoulder = blend(track, accent, 0.63);
  const rim = blend(accent, surface.rock, 0.09),
    bank = blend(accent, surface.rock, 0.36);
  const cliff = blend(accent, surface.rock, 0.56),
    stone = blend(cliff, 0x101c27, 0.4),
    deep = blend(stone, 0x02091b, 0.62);
  return (verge: number, grit: number, depth: number) => {
    if (verge < 24) return track;
    if (verge < 35 + grit) return shoulder;
    if (verge < 68 + grit) return rim;
    if (verge < 95) return bank;
    if (depth > 241) return deep;
    return depth > 145 ? stone : cliff;
  };
}

export const CHUNK_SPAN = 2048;
const CHUNK_STEP = 16;
const DEPTHS = [
  -180, -148, -118, -92, -68, -48, -36, -24, 0, 24, 36, 48, 64, 82, 102, 128, 158, 196, 244, 304, 384, 496,
];

function strip(world: World, surface: Surface, start: number, tint: ReturnType<typeof terrainPalette>) {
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
    for (let i = 0; i <= columns; i++) {
      const local = i * CHUNK_STEP;
      const x = start + local,
        y = terrain(surface, x, d, heights[i]);
      const verge = Math.abs(d);
      const grit = (rng() - 0.5) * 8;
      v.push((local - half) * 0.01, y * 0.01, d * 0.01);
      // Stretch the texels along the receding road to compensate for the
      // shallow camera angle. Increase detail down the near cliff.
      uv.push(x / 1024, d / 1940 - y / 475);
      color.push(tint(verge, grit, d));
      const a = v.length / 3 - 1,
        b = a - columns - 1;
      if (row && i) tri.push(b - 1, a - 1, b, b, a - 1, a);
    }
  }
  const geo = world.createGeometry('coast' + start, v, uv, tri, undefined, color);
  return world.addMesh((start + half) * 0.01, 0, 0, geo, 'surface-basalt').setTextureRepeat(2);
}
export function buildTerrain(world: World, surface: Surface, pads: number[], wet: boolean) {
  const height = (x: number, d: number) => terrain(surface, x, d);
  const rand = createSeededRandom(surface.title + ' rim');
  const tint = terrainPalette(surface);
  const geometry = stoneGeometry(world, tint);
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
    const road = strip(world, surface, x, tint);
    attach(x, road);
    if (wet) road.setReflection(0.085);
  }
  function rock(x: number, d: number, size: number) {
    const y = Math.min(height(x, d), height(x - size * 0.55, d), height(x + size * 0.55, d));
    const mesh = world
      .addMesh(x * 0.01, (y - 2) * 0.01, d * 0.01, geometry, 'surface-basalt')
      .setScale(size * 0.013, size * 0.008 * (0.45 + rand() * 0.8), size * 0.01)
      .setRotation(0, rand() * 6.28, rand() * 0.51 - 0.255);
    attach(x, mesh);
  }
  for (let i = 0; i < 980; i++) {
    const x = westEdge + rand() * circumference;
    const front = rand() > 0.51;
    const d = (front ? 1 : -1) * (48 + rand() * 106);
    if (pads.some((s) => Math.abs(offsetTo(x, s)) < 166)) continue;
    rock(x, d, 3 + rand() ** 3 * (front ? Math.max(9, (d - 32) * 0.3) : 49));
  }
  return chunks;
}
