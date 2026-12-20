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
    time,
    add: { world3D: () => world, image: object },
  };
  const draw = relief(scene as unknown as Phaser.Scene, new Rover(surfaces[0], cargo([])), route(1));
  function frame(now: number, base = 640) {
    time.now = now;
    draw(0, base, 1, { detail: surfaceDetail(), flash: 0, hour: 12, time: 0 } as Light, 1);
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
  budget.reset();
  expect(frame(1320, 641)).toBe(true);
  expect(world.shadows).toEqual([1024, 512, 1024]);
});
