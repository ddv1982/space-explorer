import Phaser from 'phaser';
import { terrain as surfaceHeight } from '@/systems/exploration/terrain';
import { surfaces, type Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import { createSeededRandom } from '@/utils/seededRandom';
import { runtimePerformanceBudget } from '@/systems/RuntimePerformanceBudget';
import type { Light } from './light';

type World = Phaser.GameObjects.World3D;
const smooth = (t: number) => Phaser.Math.SmoothStep(t, 0, 1);
const frequencies = [0.022, 0.052, 0.109];
// The centre lane and foundations use the same height as the physics sampler.
// Only the shoulders change with depth. One World3D unit is 100 game pixels.
function terrain(surface: Surface, x: number, d: number) {
  const y = surfaceHeight(surface, x);
  if (Math.abs(d) < 42) return y;
  const n = frequencies.reduce(
    (s, f, i) =>
      s + (Math.sin(x * f + 2 * i + Math.sin(d * f * 1.6)) * Math.cos(d * f * 1.2 - x * 0.014) * 17) / (i + 1),
    0
  );
  const shore = smooth((-d - 33) / 116);
  const rim = smooth((d - 57) / 68);

  return (
    y + n * (0.87 * rim + shore) - Math.max(0, d - 102) * 0.53 - Math.max(0, -d - 73) * 0.29 + Math.sin(d * 0.06) * 0.35
  );
}
function stoneGeometry(world: World) {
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
      c.push([0x415458, 0x829193, 0xb7bdad, 0xe5e6ca][row]);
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

function strip(world: World, surface: Surface, start: number, tint: ReturnType<typeof terrainPalette>) {
  const v = [],
    uv = [],
    tri = [],
    color = [];
  const columns = 512;
  const rng = createSeededRandom('cliff' + start);
  for (let row = 0; row <= 38; row++) {
    const d = row > 32 ? 268 + (row - 32) * 38 : -180 + row * 14;
    for (let i = 0; i <= columns; i++) {
      const x = start + i * 8,
        y = terrain(surface, x, d);
      const verge = Math.abs(d);
      const grit = (rng() - 0.5) * 8;
      v.push((x - start) * 0.01, y * 0.01, d * 0.01);
      // Stretch the texels along the receding road to compensate for the
      // shallow camera angle. Increase detail down the near cliff.
      uv.push(x / 1000, d / 1940 - y / 475);
      color.push(tint(verge, grit, d));
      const a = v.length / 3 - 1,
        b = a - columns - 1;
      if (row && i) tri.push(b - 1, a - 1, b, b, a - 1, a);
    }
  }
  const geo = world.createGeometry('coast' + start, v, uv, tri, undefined, color);
  return world.addMesh(start * 0.01, 0, 0, geo, 'surface-basalt').setTextureRepeat(2);
}
export function relief(scene: Phaser.Scene, rover: Rover, plants: { x: number; size: number }[], pads: number[]) {
  const surface = rover.world;
  const tile = surfaces.indexOf(surface);
  const height = (x: number, d: number) => terrain(surface, x, d);
  const world = scene.add.world3D(0, 0, 960, 540).setOrigin(0).setDepth(1);
  world.setShadows(13, 1024, 0.69);
  const target = (world.shadowTarget = new Phaser.Math.Vector3());
  const lamp = world.addLight(0, 0, 0, 1.48, 0xffd692, 1.6);
  const geometry = stoneGeometry(world);
  const rand = createSeededRandom(surface.title + ' rim');
  const tint = terrainPalette(surface);
  const chunks: { x: number; mesh: Phaser.GameObjects.Mesh3D }[] = [];
  for (let x = -5120; x < 19456; x += 4096) chunks.push({ x, mesh: strip(world, surface, x, tint) });
  const objects: Phaser.GameObjects.Mesh3D[] = [];
  const add = (m: Phaser.GameObjects.Mesh3D) => {
    objects.push(m);
    return m;
  };
  function rock(x: number, d: number, size: number) {
    const y = Math.min(height(x, d), height(x - size * 0.55, d), height(x + size * 0.55, d));
    return add(world.addMesh(x * 0.01, (y - 2) * 0.01, d * 0.01, geometry, 'surface-basalt'))
      .setScale(size * 0.013, size * 0.009 * (0.65 + rand() * 0.75), size * 0.01)
      .setRotation(0, rand() * 6.28, rand() * 0.51 - 0.255);
  }
  for (let i = 0; i < 980; i++) {
    const x = -3850 + rand() * 21800;
    const front = rand() > 0.51;
    const d = (front ? 1 : -1) * (48 + rand() * 106);
    if (pads.some((s) => Math.abs(s - x) < 166)) continue;
    rock(x, d, 3 + rand() ** 3 * (front ? Math.max(9, (d - 32) * 0.37) : 60));
  }
  for (const { x, size } of plants) {
    const d = -39;
    const y = terrain(surface, x, d);
    add(
      world.addQuad(x * 0.01, (y + size * 0.36) * 0.01, d * 0.01, size * 0.01, size * 0.01, 'surface-scenery', tile)
    ).setDoubleSided(true);
    for (let i = 0; i < 6; i++) rock(x + (rand() - 0.5) * size * 0.78, d + 7 + rand() * 24, rand() * 17 + 5);
  }
  const beacons = pads
    .slice(0, 7)
    .map((x) => world.addLight(x * 0.01, height(x, 0) * 0.01 + 0.28, -0.15, 1.05, surface.colour, 0.1));
  const q = new Phaser.Math.Vector3();
  let lastWidth = 0,
    lastHeight = 0,
    cell = Infinity;
  return (left: number, base: number, z: number, lighting: Light, deploy: number, mask = 0) => {
    const { width: w, height: h } = scene.scale;
    if (!w || !h) return { left, base, z };
    const ratio = Math.min(
      scene.game.canvas.width / w,
      Math.sqrt((runtimePerformanceBudget.pressure >= 2 ? 1600000 : 3200000) / (w * h))
    );
    const tw = Math.round(w * ratio),
      th = Math.round(h * ratio);
    if (lastWidth !== w || lastHeight !== h || world.width !== tw || world.height !== th) {
      world.resize(tw, th);
      world.setDisplaySize(w, h);
      lastWidth = w;
      lastHeight = h;
      cell = Infinity;
    }
    const x = rover.x * 0.01,
      y = height(rover.x, 0) * 0.01;
    const span = h / (z * 100);
    const cam = world.camera;
    const elevation = 0.236;
    const distance = span / (2 * Math.tan(0.292));
    const dx = x + (w * 0.04) / (z * 100);
    const center = (base - h * 0.5) / (100 * z);
    cam
      .setPerspective((0.584 * 180) / Math.PI, 0.1, 95)
      .setPosition(dx, center + distance * Math.sin(elevation), distance * Math.cos(elevation))
      .lookAt(dx, center, 0)
      .update();
    const c = Math.floor(x * 2);
    if (c !== cell) {
      cell = c;
      const reach = (w / (z * 100)) * 0.65 + 2.7;
      for (const m of objects) m.setVisible(Math.abs(m.x - dx) < reach);
      for (const chunk of chunks) chunk.mesh.setVisible(Math.abs((chunk.x + 2048) * 0.01 - dx) < reach + 20.48);
    }
    const { day, dusk, sun } = lighting;
    const rgb = Phaser.Display.Color.GetColor;
    world.setFog(day > 0.6 ? surface.colour : 0x233555, distance + 1.6, distance + 7.7);
    world.setAmbientColor(
      rgb(40 + day * 86 + lighting.heat * 84, 54 + day * 111 + lighting.heat * 17, 93 + day * 97 + lighting.flash * 48)
    );
    world.setDirectionalLight(
      (0.5 - sun) * 2.1 - 0.23,
      -0.52 - lighting.angle * 0.68,
      0.4,
      day < 0.15 ? 0x94bcff : dusk > 0.6 ? 0xffab68 : 0xffe4bd,
      0.43 + day * 0.87
    );
    target.set(x, y, 0);
    lamp
      .setPosition(x + rover.direction * 0.71, rover.y * 0.01 + 0.27, 0.06)
      .setIntensity(deploy * (0.5 + 2.35 * (1 - day)));
    beacons.forEach((lamp, i) => lamp.setIntensity(mask & (1 << i) ? 1.1 - 0.6 * day : 0.14));
    cam.project(x, y, 0, q);
    const zoom = (z * distance) / q.z;

    return { base: (q.y * h) / th + y * 100 * zoom, left: rover.x - (q.x * w) / tw / zoom, z: zoom };
  };
}
