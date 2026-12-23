import { afterEach, expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../src/config/surfaces';
import type { Light } from '../src/scenes/surface/light';
import type { Weather } from '../src/scenes/surface/navigation';
import { Rover } from '../src/systems/exploration/rover';
import { cargo, route } from '../src/systems/exploration/survey';
import { runtimePerformanceBudget as budget } from '../src/systems/RuntimePerformanceBudget';

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
mock.module('phaser', () => ({
  default: {
    Math: {
      Clamp: clamp,
      Linear: (a: number, b: number, t: number) => a + (b - a) * t,
      SmoothStep: () => 0,
      Wrap: (x: number) => x,
      Vector3: class {
        x = 0;
        y = 0;
        z = 1;
        set() {}
      },
    },
    Display: { Color: { GetColor: () => 0 } },
  },
}));
const { climate, surfaceDetail } = await import('../src/scenes/surface/climate');
const { relief } = await import('../src/scenes/surface/relief');

afterEach(() => budget.reset());

function object() {
  return new Proxy(
    { visible: true, sizes: 0, shadows: [] as number[] },
    {
      get(target, key, self) {
        if (key in target) return Reflect.get(target, key);
        if (key === 'camera') return self;
        if (key === 'addParticles') return object;
        return (a: number | boolean, b: number) => {
          if (key === 'setVisible') target.visible = Boolean(a);
          if (key === 'setDisplaySize') target.sizes++;
          if (key === 'setShadows') target.shadows.push(b);
          if (key === 'resize') Object.assign(target, { width: a, height: b });
          return self;
        };
      },
    }
  );
}

function overload() {
  for (let i = 0; i < 40; i++) budget.sampleFrame(1000 / 30);
}

test('storm particles keep their seeded size through pressure, calm and recovery', () => {
  const images: ReturnType<typeof object>[] = [];
  const image = () => {
    const sprite = object();
    images.push(sprite);
    return sprite;
  };
  const scene = { scale: { width: 1280, height: 720 }, add: { image, rectangle: object, graphics: object } };
  const draw = climate(scene as unknown as Phaser.Scene, surfaces[0], { wind: 1 } as Weather);
  const particles = images.slice(1);
  function storm(power = 1) {
    draw({ detail: surfaceDetail(), storm: power, time: 1, wind: 1, cyclone: 0 } as Light, 1, 0);
    return particles.filter((p) => p.visible).length;
  }
  expect(storm()).toBe(104);
  overload();
  expect(storm()).toBe(81);
  overload();
  expect(storm()).toBe(36);
  expect(storm(0)).toBe(0);
  budget.reset();
  expect(storm()).toBe(104);
  expect(particles.every((p) => p.sizes === 1)).toBe(true);
});

test('parked relief reuses the reduced target, but reframing or recovery redraws immediately', () => {
  const world = object();
  const time = { now: 0 };
  const scene = {
    scale: { width: 1920, height: 1080 },
    game: { canvas: { width: 1920 } },
    textures: { exists: () => false },
    time,
    add: { world3D: () => world, image: object },
  };
  const draw = relief(scene as unknown as Phaser.Scene, new Rover(surfaces[0], cargo([])), route(1));
  function frame(now: number, base = 640, power = 0) {
    time.now = now;
    draw(0, base, 1, { detail: surfaceDetail(), flash: 0, hour: 12, time: 0, aura: { power } } as Light, 1);
    return world.visible;
  }
  expect(frame(1)).toBe(true);
  overload();
  expect(frame(20)).toBe(true);
  expect(world.shadows).toEqual([1024]);
  overload();
  expect(frame(40)).toBe(true);
  expect(frame(640)).toBe(true);
  expect(frame(660)).toBe(false);
  expect(frame(680, 641)).toBe(true);
  expect(frame(1280, 641)).toBe(true);
  expect(frame(1300, 641)).toBe(false);
  // The light of the living aurora moves over ground that is standing still.
  expect(frame(1310, 641, 0.4)).toBe(true);
  expect(frame(1910, 641)).toBe(true);
  expect(frame(1930, 641)).toBe(false);
  budget.reset();
  expect(frame(1950, 641)).toBe(true);
  expect(world.shadows).toEqual([1024, 512, 1024]);
});

test('relief projects conservative crop/cover bounds and staggers density-only resizes', () => {
  const crops: number[][] = [];
  const stillCrops: number[][] = [];
  const resizes: number[][] = [];
  let camX = 0,
    camY = 0,
    camZ = 1,
    lookY = 0,
    fov = 0.584;
  const world = new Proxy(
    { visible: true, isCropped: false, width: 1920, height: 1080 },
    {
      get(target, key, self) {
        if (key in target) return Reflect.get(target, key);
        if (key === 'camera') {
          return new Proxy(
            {},
            {
              get(_t, k, camSelf) {
                if (k === 'setPerspective')
                  return (deg: number) => {
                    fov = (deg * Math.PI) / 180;
                    return camSelf;
                  };
                if (k === 'setPosition')
                  return (x: number, y: number, z: number) => {
                    camX = x;
                    camY = y;
                    camZ = z;
                    return camSelf;
                  };
                if (k === 'lookAt')
                  return (_x: number, y: number) => {
                    lookY = y;
                    return camSelf;
                  };
                if (k === 'project') {
                  return (wx: number, wy: number, wz: number, out: { x: number; y: number; z: number }) => {
                    const dy = camY - lookY;
                    const len = Math.hypot(dy, camZ);
                    const fy = -dy / len,
                      fz = -camZ / len;
                    const uy = -fz,
                      uz = fy;
                    const rx = wx - camX,
                      ry = wy - camY,
                      rz = wz - camZ;
                    const depth = ry * fy + rz * fz;
                    const up = ry * uy + rz * uz;
                    const halfH = depth * Math.tan(fov * 0.5);
                    out.x = target.width * (0.5 + rx / (2 * halfH * (target.width / target.height)));
                    out.y = target.height * (0.5 - up / (2 * halfH));
                    out.z = depth;
                    return out;
                  };
                }
                return () => camSelf;
              },
            }
          );
        }
        if (key === 'addParticles') return object;
        return (...args: number[]) => {
          if (key === 'resize') {
            target.width = args[0];
            target.height = args[1];
            resizes.push([args[0], args[1]]);
          }
          if (key === 'setCrop') {
            target.isCropped = args.length > 0;
            crops.push(args);
          }
          return self;
        };
      },
    }
  );
  const still = new Proxy(
    { visible: false, isCropped: false },
    {
      get(target, key, self) {
        if (key in target) return Reflect.get(target, key);
        return (...args: number[]) => {
          if (key === 'setVisible') target.visible = Boolean(args[0]);
          if (key === 'setCrop') {
            target.isCropped = args.length > 0;
            stillCrops.push(args);
          }
          return self;
        };
      },
    }
  );
  const canvas = { width: 1920, height: 1080 };
  const scale = { width: 1280, height: 720 };
  const time = { now: 10 };
  const scene = {
    scale,
    game: { canvas },
    textures: { exists: () => false },
    time,
    add: { world3D: () => world, image: () => still },
  };
  const covers: number[] = [];
  const lighting = {
    detail: true,
    flash: 0,
    hour: 12,
    time: 1,
    day: 1,
    dusk: 0,
    sun: 0.5,
    angle: 1,
    shade: 1,
    heat: 0,
    aura: { power: 0 },
    wetness: 0,
    coverGround: (top: number) => covers.push(top),
  } as unknown as Light;
  const draw = relief(scene as unknown as Phaser.Scene, new Rover(surfaces[3], cargo([])), route(4));
  draw(-640, 480, 1, lighting, 1);
  expect(resizes).toEqual([]);
  const cropY = crops.at(-1)![1];
  const covered = covers.at(-1)!;
  expect(cropY).toBeGreaterThan(0);
  expect(cropY).toBeLessThan(covered * world.height);
  expect(covered).toBeGreaterThan(0.4);
  expect(covered).toBeLessThan(1);

  // Held still frame preserves the active crop once parked past the settle window.
  time.now = 3000;
  draw(-640, 480, 1, lighting, 1);
  time.now = 3020;
  draw(-640, 480, 1, lighting, 1);
  expect(still.visible).toBe(true);
  expect(stillCrops.at(-1)?.[1]).toBe(cropY);

  // Density step-up without viewport change defers 3D target resize by 1 frame.
  time.now = 3100;
  canvas.width = 2560;
  canvas.height = 1440;
  draw(-640, 480, 1, lighting, 1);
  expect(resizes).toEqual([]);
  draw(-640, 480, 1, lighting, 1);
  expect(resizes).toEqual([[2560, 1440]]);

  // Viewport + canvas resize together resizes immediately (no deferral).
  scale.width = 1600;
  scale.height = 900;
  canvas.width = 1600;
  canvas.height = 900;
  draw(-640, 480, 1, lighting, 1);
  expect(resizes).toEqual([
    [2560, 1440],
    [1600, 900],
  ]);

  // Extreme zoom-out where camZ > 15.7 and skirt could lift above bottom keeps covered = 1.
  draw(-640, -1200, 0.2, lighting, 1);
  expect(covers.at(-1)).toBe(1);
});
