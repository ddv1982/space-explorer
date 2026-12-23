import { expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';
import { outcrop, surfaces } from '../src/config/surfaces';
import { cargo, circumference, landings, offsetTo, route, westEdge } from '../src/systems/exploration/survey';
import { Rover } from '../src/systems/exploration/rover';
import type { Light } from '../src/scenes/surface/light';
import { terrain } from '../src/systems/exploration/terrain';

const Clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
function SmoothStep(n: number, a: number, b: number) {
  const t = Clamp((n - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
mock.module('phaser', () => ({
  default: { Math: { Clamp, SmoothStep }, Display: { Color: { IntegerToRGB: () => ({ r: 1, g: 1, b: 1 }) } } },
}));
const { bucketAt, buildTerrain, CHUNK_SPAN } = await import('../src/scenes/surface/terrainMesh');
const { tireTracks } = await import('../src/scenes/surface/tireTracks');

test('tread and raised lip follow both contact samples without overdrawing a reversal or a jump', () => {
  const lines: number[][] = [];
  const ink = new Proxy(
    {},
    {
      get:
        (_target, method, self) =>
        (...args: number[]) => {
          if (method === 'lineBetween') lines.push(args);
          return self;
        },
    }
  );
  const scene = { scale: { width: 640 }, add: { graphics: () => ink } } as unknown as Phaser.Scene;
  const rover = new Rover(surfaces[0], cargo([]));
  const tracks = tireTracks(scene, rover);
  const drive = (x: number, grounded = true, wear = 0) => tracks(2500, 400, 1, grounded, true, wear, x);
  drive(2640);
  drive(2648);
  const a = rover.surface(2644),
    b = rover.surface(2652);
  expect(lines).toEqual([
    [84, 3 - a, 92, 3 - b],
    [84, 4.5 - a, 92, 4.5 - b],
  ]);
  drive(2640);
  drive(2656, false);
  drive(2672);
  expect(lines).toHaveLength(2);
  drive(2640, false, 1);
  drive(2640);
  drive(2648);
  expect(lines).toHaveLength(4);
});

test('the shared outcrop uses valid triangle and palette indices on every world', () => {
  const { vertices, uv, indices, bands } = outcrop;
  expect(vertices).toHaveLength(3 * bands.length);
  expect(uv).toHaveLength(2 * bands.length);
  expect(indices.length % 3).toBe(0);
  expect(indices.every((i) => i >= 0 && i < bands.length)).toBe(true);
  for (const { strata } of surfaces) {
    expect(bands.every((i) => Number.isInteger(strata.palette[i]))).toBe(true);
  }
});

const grounds = [...surfaces.entries()].flatMap(([index, surface]) => [
  { index, surface, painted: false },
  { index, surface, painted: true },
]);
for (const { index, surface, painted } of grounds) {
  if (surface.vehicle === 'Skimming') continue;
  test(`${surface.event}${painted ? ', painted,' : ''} keeps the wheel lane, pads and strip joins clear`, () => {
    expect(surface.strata.cuts).toBeGreaterThan(0);
    expect(Number.isInteger(surface.strata.cuts)).toBe(true);
    const pads = [...route(index + 1), ...landings];
    const strips: { v: number[]; uv: number[]; color: number[]; normals: number[] }[] = [];
    let stones = 0;
    const world = {
      createGeometry(name: string, v: number[], uv: number[], _tri: number[], normals: number[], color: number[]) {
        if (name.startsWith('coast')) strips.push({ v, uv, color, normals });
        return name;
      },
      addMesh(x: number, _y: number, d: number, name: string) {
        if (name === 'salt') {
          stones++;
          expect(Math.min(...pads.map((p) => Math.abs(offsetTo(x * 100, p))))).toBeGreaterThanOrEqual(166);
        }
        return {
          setTextureRepeat() {
            return this;
          },
          setReflection() {},
          setRotation() {
            return this;
          },
          setScale(_width: number, _height: number, depth: number) {
            // Reserve room for the wide face to turn without crossing the lane.
            expect(Math.abs(d) - depth * 2).toBeGreaterThanOrEqual(0.42 - 1e-10);
            return this;
          },
        };
      },
    };
    const { minRoad, maxTop } = buildTerrain(
      world as unknown as Phaser.GameObjects.World3D,
      surface,
      pads,
      index % 2 === 0,
      painted
    );
    // Painted ground carries its own stones.
    expect(stones > 0).toBe(!painted);
    expect(stones).toBeLessThan(490);
    expect(strips.length * CHUNK_SPAN).toBe(circumference);
    for (const [i, { v, uv, color, normals }] of strips.entries()) {
      const next = strips[(i + 1) % strips.length];
      const centre = westEdge + (i + 0.5) * CHUNK_SPAN;
      for (let j = 0; j < color.length; j++) {
        const b = bucketAt(centre + v[j * 3] * 100);
        expect(maxTop[b]).toBeGreaterThanOrEqual(v[j * 3 + 1] - 1e-6);
        if (v[j * 3 + 2] === 0) expect(minRoad[b]).toBeLessThanOrEqual(v[j * 3 + 1] + 1e-6);
      }
      // Project the very front of each strip as in relief(). A wide lens on a
      // tall phone previously showed sky below the ground at the summit.
      if (surface.event === 'embers' || surface.event === 'clock') {
        const near = v[v.length - 1];
        const distance = 22 / (2 * Math.tan(0.292));
        for (let j = v.length - 3; j >= 0 && v[j + 2] === near; j -= 3) {
          const dy = v[j + 1] + 1; // camera looks at y = -100 in road units
          const depth = distance - dy * Math.sin(0.236) - near * Math.cos(0.236);
          const down = near * Math.sin(0.236) - dy * Math.cos(0.236);
          expect(down).toBeGreaterThan(depth * Math.tan(0.292));
        }
      }
      let k = 0;
      for (let j = 0; j < color.length; j++) {
        const x = v[j * 3] * 100;
        if (x === -CHUNK_SPAN / 2) k = j;
        if (Math.abs(v[j * 3 + 2]) < 0.42) {
          expect(v[j * 3 + 1] * 100).toBeCloseTo(terrain(surface, centre + x), 9);
        }
        if (x !== CHUNK_SPAN / 2) continue;
        expect(color[j]).toBe(next.color[k]);
        expect(Math.hypot(...normals.slice(j * 3, j * 3 + 3))).toBeCloseTo(1, 9);
        for (let axis = 0; axis < 3; axis++) expect(normals[j * 3 + axis]).toBeCloseTo(next.normals[k * 3 + axis], 9);
        expect(v[j * 3 + 1]).toBeCloseTo(next.v[k * 3 + 1], 9);
        expect(uv[j * 2 + 1]).toBeCloseTo(next.uv[k * 2 + 1], 9);
        const delta = uv[j * 2] - next.uv[k * 2];
        expect(delta).toBeCloseTo(Math.round(delta), 9);
      }
    }
  });
}

const { rockFace, packSkyline } = await import('../src/scenes/surface/ground');

test('both horizon rows preserve the road through every shelf and valley', () => {
  const width = 2048;
  const strip = new Uint8ClampedArray(width * 2 * 4);
  const height = (i: number) => strip[i * 4] * 8 + strip[i * 4 + 1] / 32 - 1024;
  for (const world of surfaces) {
    packSkyline(world, world.vehicle === 'Skimming', strip);
    let sampleError = 0,
      interpolatedError = 0;
    for (let i = 0; i < width; i++) {
      const x = (i * circumference) / width;
      const y = terrain(world, x);
      sampleError = Math.max(sampleError, Math.abs(y - height(i)), Math.abs(y - height(i + width)));
      const middle = (height(i) + height((i + 1) % width)) * 0.5;
      interpolatedError = Math.max(interpolatedError, Math.abs(middle - terrain(world, x + circumference / width / 2)));
    }
    expect(sampleError).toBeLessThan(0.016);
    expect(interpolatedError).toBeLessThan(0.4);
  }
});

const still = {
  time: 0,
  day: 1,
  heat: 0,
  wetness: 0,
  storm: 0,
  surge: 0,
  aura: { power: 0 },
  school: [300, 510, 0.7],
} as Light;
function groundProbe() {
  const uniforms = new Map<string, number | number[]>();
  const shader = new Proxy(
    {},
    {
      get: (_target, method, self) => (name: string, value: number | number[]) => {
        if (method === 'setUniform') uniforms.set(name, value);
        return self;
      },
    }
  );
  const scene = {
    add: { shader: () => shader },
    textures: { exists: () => true },
    scale: { width: 1280, height: 720 },
  } as unknown as Phaser.Scene;
  return { scene, uniforms };
}

test('the 2D and overlay passes receive the same moving dune and reflected light', () => {
  const { scene, uniforms } = groundProbe();
  for (const level of [6, 1]) {
    const rover = new Rover(surfaces[level - 1], cargo([]));
    rover.relocate(rover.wonder.centre);
    rover.speed = 100;
    rover.step(0.1, { drive: 0, boost: false, brake: false, lift: 0 });
    expect(rover.wonder.response).toBeGreaterThan(0);
    for (const overlay of [true, false]) {
      uniforms.clear();
      const draw = rockFace(scene, rover, overlay);
      draw(rover.x - 640, 450, 1, still, 1);
      expect(uniforms.get('uOverlay')).toBe(Number(overlay));
      expect(uniforms.get('uWave')).toEqual(rover.wonder.wave);
      expect(uniforms.get('uWater')).toEqual([1, rover.wonder.response, level === 6 ? -1 : -3, Number(level === 6)]);
    }
  }
});

test('both cave banks respond to the same tide on either rendering path', () => {
  const rover = new Rover(surfaces[0], cargo([]));
  for (const overlay of [true, false]) {
    const { scene, uniforms } = groundProbe();
    const draw = rockFace(scene, rover, overlay);
    for (const tide of [0, 0.5, 1]) {
      rover.relocate(2749 + tide * 1802);
      rover.wonder.tide = tide;
      draw(rover.x - 640, 450, 1, still, 1);
      expect((uniforms.get('uWater') as number[])[3]).toBe(tide);
    }
  }
});

test('a stopped crawler leaves the rail buried until a sweep, and a boost jet follows the real ground clearance', () => {
  const { scene, uniforms } = groundProbe();
  for (const overlay of [true, false]) {
    for (const level of [6, 3]) {
      const rover = new Rover(surfaces[level - 1], cargo([]));
      rover.relocate(rover.wonder.centre);
      rover.step(0.1, { drive: 0, brake: true, boost: false, lift: 0 });
      const draw = rockFace(scene, rover, overlay);
      const response = () => {
        draw(rover.x - 640, 450, 1, still, 1);
        return (uniforms.get('uWater') as number[])[3];
      };
      expect(response()).toBe(0);
      if (level === 6) {
        rover.wonder.chime = 1;
        expect(response()).toBe(1);
      } else {
        rover.boosting = true;
        rover.y = rover.wheels[1] + 24;
        expect(response()).toBeCloseTo(25, 6);
      }
    }
  }
});

test('ceiling dust settles under the reversed gravity field ahead of the wheels', () => {
  const { scene, uniforms } = groundProbe();
  const rover = new Rover(surfaces[9], cargo([]));
  const draw = rockFace(scene, rover);
  for (const [x, expected] of [
    [7000, 0],
    [7200, 1],
    [11000, 0],
  ]) {
    rover.relocate(x);
    draw(x - 640, 450, 1, { ...still, restored: 1 }, 1, 1);
    expect((uniforms.get('uWater') as number[])[3]).toBe(expected);
  }
});

test('rain reflections and molten glass share their respective weather envelopes on both tiers', () => {
  const { scene, uniforms } = groundProbe();
  const weather = { ...still, wetness: 0.6, surge: 0.91 };
  for (const overlay of [true, false]) {
    for (const world of [surfaces[0], surfaces[2]]) {
      const rover = new Rover(world, cargo([]));
      rover.relocate(rover.wonder.centre);
      const draw = rockFace(scene, rover, overlay);
      draw(rover.x - 640, 450, 1, weather, 1);
      expect(uniforms.get('uFilm')).toBe(world.event === 'embers' ? weather.surge : weather.wetness);
      draw(rover.x - 640, 450, 1, still, 1);
      expect(uniforms.get('uFilm')).toBe(0);
    }
  }
});
