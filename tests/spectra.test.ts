import { expect, mock, test } from 'bun:test';
import { surfaces, type Surface } from '../src/config/surfaces';
import { ease } from '../src/systems/flight/passage';
import type { WeatherFront } from '../src/systems/exploration/weatherFront';

mock.module('phaser', () => ({
  default: {
    GameObjects: { Events: { DESTROY: 'destroy' } },
    Math: {
      Clamp: (n: number, a: number, b: number) => Math.min(b, Math.max(a, n)),
      Linear: (a: number, b: number, f: number) => a + (b - a) * f,
      SmoothStep: (n: number, a: number, b: number) => ease((n - a) / (b - a)),
    },
  },
}));
mock.module('../src/scenes/surface/plates', () => ({
  plates: ['surface-sky'],
  skyWidth: () => 2048,
  backdrop: () => [],
  coastline: () => Object.assign(() => ({ pair: 0, blend: 0 }), { reconnect() {} }),
}));
const { daylight, topInset } = await import('../src/scenes/surface/light');

function visit(world: Surface) {
  const passes: Record<string, number[]>[] = [];
  const scene = {
    textures: { exists: () => true, get: () => ({}) },
    scale: { width: 390, height: 844 },
    add: {
      shader({ fragmentSource }: { fragmentSource: string }) {
        const uniforms: Record<string, number[]> = {};
        passes.push(uniforms);
        return {
          setDepth() {
            return this;
          },
          setRenderToTexture() {
            return this;
          },
          setPosition() {
            return this;
          },
          setScale() {
            return this;
          },
          once() {},
          setUniform(key: string, value: number[] | number) {
            expect(fragmentSource).toContain(` ${key};`);
            uniforms[key] = typeof value === 'number' ? [value] : [...value];
            return this;
          },
        };
      },
    },
  };
  const original = globalThis.window;
  try {
    Object.assign(globalThis, { window: new EventTarget() });
    const draw = daylight(scene as never, world);
    return { draw, dome: passes[0], sky: passes[1] };
  } finally {
    if (original) globalThis.window = original;
    else Reflect.deleteProperty(globalThis, 'window');
  }
}

test('all fourteen skies keep distinct fill and rim light and share twilight across both passes', () => {
  const fills = new Set<string>();
  const rims = new Set<string>();
  for (const world of surfaces) {
    const { draw, dome, sky } = visit(world);
    fills.add(dome.uFill.join());
    rims.add(dome.uRim.join());
    expect(dome.uSunset).toEqual(sky.uSunset);
    for (const colour of [dome.uFill, dome.uRim, dome.uSunset]) {
      expect(colour).toHaveLength(3);
      expect(colour.every((channel) => channel >= 0 && channel <= 1)).toBe(true);
    }
    for (const [hour, day, dusk] of [
      [12, 1, 0],
      [18, 0.5, 1],
      [0, 0, 0],
    ]) {
      draw(hour, 0, 1, 5);
      expect(dome.uSun[0]).toBeCloseTo(day);
      expect(dome.uSun[1]).toBeCloseTo(dusk);
      expect(sky.uLight.slice(0, 3)).toEqual(dome.uSun.slice(0, 3));
    }
  }
  expect(fills.size).toBe(14);
  expect(rims.size).toBe(14);
});

test('storm light tracks the bolt through a portrait crop and Still suppresses the flash', () => {
  const conditions = { storm: 1, lightning: 0.7, model: { fork: 0.8 } } as WeatherFront;
  for (const world of surfaces.slice(0, 2)) {
    const { draw, dome, sky } = visit(world);
    for (const zoom of [1, 1.6]) {
      const frame = draw(12, 0, zoom, 5, { conditions });
      expect((dome.uSun[3] - frame.view[2]) / frame.view[0]).toBeCloseTo(frame.strikeX);
      expect(dome.uClimate[2]).toBe(1);
      expect(sky.uClimate[2]).toBe(1);
      expect(dome.uEffects[3]).toBeCloseTo(0.7);
    }
    draw(12, 0, 1, 0, { conditions });
    expect(dome.uEffects[3]).toBe(0);
  }
});

test('the 42 compositions stay in bounds and framing agrees across every handoff', () => {
  for (const { event } of surfaces)
    for (let i = 0; i < 3; i++)
      for (const aspect of [390 / 844, 16 / 9, 3440 / 1440])
        for (const zoom of [0.92, 1.02, 1.12]) {
          const h = 1 / (Math.max(1, aspect * 0.5) * zoom * 1.12);
          const a = topInset(event, i, -1, h);
          expect(a).toBeGreaterThanOrEqual(0);
          expect(a + h).toBeLessThanOrEqual(1);
          expect(topInset(event, i, 0.64, h)).toBeCloseTo(topInset(event, (i + 1) % 3, -1, h));
          if (event === 'clock' && i === 0) expect(a).toBeLessThanOrEqual(0.012);
        }
});
