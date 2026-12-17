import { trails } from '@/config/trails';
import { circumference, westEdge, extent, offsetTo } from '@/systems/exploration/survey';
import Phaser from 'phaser';
import { terrain as surfaceHeight, type scenery } from '@/systems/exploration/terrain';
import type { Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import { createSeededRandom } from '@/utils/seededRandom';
import { runtimePerformanceBudget } from '@/systems/RuntimePerformanceBudget';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import { hasFoliage, type Light } from './light';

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

const CHUNK_SPAN = 2048;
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
export function relief(scene: Phaser.Scene, rover: Rover, plants: ReturnType<typeof scenery>, pads: number[]) {
  const surface = rover.world;
  const height = (x: number, d: number) => terrain(surface, x, d);
  function renderRatio(w: number, h: number) {
    return Math.min(
      scene.game.canvas.width / w,
      Math.sqrt((runtimePerformanceBudget.pressure >= 2 ? 1600000 : 3200000) / (w * h))
    );
  }
  const { width, height: viewHeight } = scene.scale;
  const initial = width && viewHeight ? renderRatio(width, viewHeight) : 1;
  const world = scene.add
    .world3D(0, 0, Math.max(1, Math.round(width * initial)), Math.max(1, Math.round(viewHeight * initial)))
    .setOrigin(0)
    .setDepth(1)
    .setDisplaySize(width, viewHeight);
  world.setShadows(13, 1024, 0.69);
  world.setCulling(10);
  const target = (world.shadowTarget = new Phaser.Math.Vector3());
  const lamp = world.addSpotLight(0, 0, 0, 2.1, 0xffd692, 1.8, 1.55, 0.76);
  const wet = surface.event === 'shoal' || surface.event === 'garden' || surface.event === 'choir';
  const ash = surface.event === 'embers';
  // Drive the emitter from the surface clock. Pausing an instrument, opening
  // the camera or using Still mode must also pause the GPU simulation.
  const spray = world.addParticles(0, 0, 0, PARTICLE_ATLAS, {
    frame: ash ? PARTICLE.glow : PARTICLE.smoke,
    active: false,
    maxParticles: 44,
    frequency: 42,
    lifespan: 870,
    speed: { min: 0.15, max: 0.46 },
    spread: 39,
    gravityY: ash ? 0.43 : -0.6,
    size: { start: ash ? 0.06 : 0.12, end: ash ? 0.015 : 0.32 },
    alpha: { start: ash ? 0.93 : 0.37, end: 0 },
    tint: ash ? 0xff9637 : wet ? 0xb7eaff : 0xe6ba97,
    zone: { x: 0.23, y: 0.04, z: 0.13 },
  });
  // Compile the particle program during descent, before the first thrust.
  if (!rover.spec.lift) spray.emitParticle(1, 0, -200, 0);
  let then = 0;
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
  const foliage: { plant: Phaser.GameObjects.Mesh3D; weight: number }[] = [];
  for (const { x, size, tile } of plants) {
    const d = -39;
    const y = terrain(surface, x, d);
    const plant = world
      .addQuad(x * 0.01, (y + size * 0.36) * 0.01, d * 0.01, size * 0.01, size * 0.01, 'surface-scenery', tile)
      .setDoubleSided(true);
    attach(x, plant);
    if (hasFoliage(surface)) foliage.push({ plant, weight: 0.7 + 0.3 * Math.sin(x) });
    for (let i = 0; i < 6; i++) rock(x + (rand() - 0.5) * size * 0.78, d + 7 + rand() * 24, rand() * 17 + 5);
  }
  // Only solid architecture casts a local pool of light. Seams and
  // weather signals are lit by the surface effects at their real depth.
  const site = trails[surface.event].landmark;
  const beacon =
    site === undefined
      ? undefined
      : world.addLight(0, height(pads[site], 0) * 0.01 + 0.28, -0.15, 1.05, surface.colour, 0.1);
  let sector = -1;
  const projection = { left: 0, base: 0, z: 0 };
  // Reuse the existing colour target for the slow daylight cycle when
  // parked. Weather, sky and wildlife continue at the display cadence.
  const stillFrame = scene.add.image(0, 0, world.texture).setDepth(1).setOrigin(0).setVisible(false);
  let quiet = 0,
    lastX = NaN,
    lastY = NaN,
    lastScale = NaN,
    lastLeft = NaN,
    lastEmission = -1,
    lastSun = 0,
    held = 0;

  const q = new Phaser.Math.Vector3();
  let lastWidth = width,
    lastHeight = viewHeight;
  return (left: number, base: number, z: number, lighting: Light, deploy: number, mask = 0, away = false) => {
    const { width: w, height: h } = scene.scale;
    if (!w || !h) return projection;
    const ratio = renderRatio(w, h);
    const tw = Math.round(w * ratio),
      th = Math.round(h * ratio);
    if (lastWidth !== w || lastHeight !== h || world.width !== tw || world.height !== th) {
      if (world.width !== tw || world.height !== th) world.resize(tw, th);
      world.setDisplaySize(w, h);
      quiet = 0;
      lastWidth = w;
      lastHeight = h;
    }
    const emission = away || site === undefined ? 0 : mask & (1 << site) ? 2 : 1;
    const settled =
      lastX === rover.x &&
      lastY === rover.y &&
      lastScale === z &&
      lastLeft === left &&
      deploy === 1 &&
      lastEmission === emission &&
      lighting.flash < 0.001 &&
      Math.abs(lastSun - lighting.sun) < 0.002;
    const now = scene.time.now;
    if (!settled || !quiet) quiet = now;
    if (now - quiet > 2500 && now - held < 65) {
      if (!stillFrame.visible) {
        world.setVisible(false);
        stillFrame.setDisplaySize(w, h).setVisible(true);
      }
      return projection;
    }
    held = now;
    if (stillFrame.visible) {
      stillFrame.setVisible(false);
      world.setVisible(true);
    }
    lastX = rover.x;
    lastY = rover.y;
    lastScale = z;
    lastLeft = left;
    lastEmission = emission;
    lastSun = lighting.sun;
    const index = Math.floor((rover.x - westEdge) / CHUNK_SPAN);
    if (index !== sector) {
      sector = index;
      const anchor = chunks[index].center;
      for (const chunk of chunks) {
        const shift = Math.round((anchor - chunk.center) / circumference) * circumference;
        if (shift === chunk.shift) continue;
        for (const mesh of chunk.meshes) mesh.x += (shift - chunk.shift) * 0.01;
        chunk.shift = shift;
      }
      if (beacon && site !== undefined) beacon.x = (anchor + offsetTo(anchor, pads[site])) * 0.01;
    }
    const x = rover.x * 0.01,
      y = height(rover.x, 0) * 0.01;
    for (const { plant, weight } of foliage) {
      if (Math.abs(plant.x - x) < 10) plant.rotationZ = -lighting.breeze * weight;
    }
    const span = h / (z * 100);
    const cam = world.camera;
    const elevation = 0.236;
    const distance = span / (2 * Math.tan(0.292));
    const dx = (left + (w * 0.5) / z) * 0.01;
    const center = (base - h * 0.5) / (100 * z);
    cam
      .setPerspective((0.584 * 180) / Math.PI, 0.1, 95)
      .setPosition(dx, center + distance * Math.sin(elevation), distance * Math.cos(elevation))
      .lookAt(dx, center, 0)
      .update();
    const { day, dusk, sun } = lighting;
    if (wet && world.environment?.texture !== lighting.reflection) world.setEnvironment(lighting.reflection);
    world.normalStrength = lighting.detail ? 0.56 : 0;
    const dt = (lighting.time - then) * 1000;
    then = lighting.time;
    spray.visible = !rover.spec.lift && lighting.detail && then > 0;
    if (spray.visible && dt > 0) {
      spray.setPosition(x - rover.direction * 0.34, y + 0.04, 0.07);
      spray.emitting = deploy === 1 && Math.abs(rover.speed) > 40 && rover.y < y * 100 + 10;
      spray.active = true;
      spray.update(dt);
      spray.active = false;
    }
    const rgb = Phaser.Display.Color.GetColor;
    // Radial fog should begin beyond the road, including its widescreen edges.
    const fog = Math.max(distance + 1.6, Math.hypot(distance, w / (200 * z)) + 0.18);
    world.setFog(day > 0.6 ? surface.colour : 0x233555, fog, fog + 6.1);
    world.setAmbientColor(
      rgb(40 + day * 86 + lighting.heat * 84, 54 + day * 111 + lighting.heat * 17, 93 + day * 97 + lighting.flash * 48)
    );
    world.setDirectionalLight(
      (0.5 - sun) * 2.1 - 0.23,
      -0.52 - lighting.angle * 0.68,
      0.4,
      day < 0.15 ? 0x94bcff : dusk > 0.6 ? 0xffab68 : 0xffe4bd,
      0.43 + day * 0.87 * lighting.shade
    );
    target.set(x, y, 0);
    lamp
      .setPosition(x + rover.direction * 0.45, rover.y * 0.01 + 0.34, 0.06)
      .setDirection(rover.direction, rover.direction * rover.tilt - 0.63, -0.04)
      // A black spotlight contributes nothing during descent and keeps the same shader on touchdown.
      .setColor(deploy ? 0xffd692 : 0)
      .setIntensity(deploy ? deploy * (0.5 + 2.35 * (1 - day)) : 1);

    // Mute the source behind a tunnel without changing the shader variant.
    beacon?.setColor(emission ? surface.colour : 0).setIntensity(emission === 2 ? 1.1 - 0.6 * day : 0.14);
    cam.project(x, y, 0, q);
    const zoom = (z * distance) / q.z;

    projection.base = (q.y * h) / th + y * 100 * zoom;
    projection.left = rover.x - (q.x * w) / tw / zoom;
    projection.z = zoom;
    return projection;
  };
}
