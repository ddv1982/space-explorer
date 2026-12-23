import { expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../src/config/surfaces';
import { footfalls, read, strides } from '../src/config/wonders/brassStrider';
import type { Light } from '../src/scenes/surface/light';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';
import { type Appearance, Visitor } from '../src/systems/exploration/visitor';

mock.module('phaser', () => ({
  default: {
    BlendModes: { ADD: 1 },
    Math: { Clamp: (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)) },
  },
}));
const { livingClockwork } = await import('../src/scenes/surface/wonders/livingClockwork');
const tempo = { ripple: 11, gaze: 28, descent: 37, greeting: 15, met: read };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;

function stage(width = 1280, height = 720) {
  const uniforms: Record<string, number[] | number> = {};
  let visible = false,
    place = NaN,
    loose = 0;
  const shown: boolean[] = [];
  const thing = (record: boolean) => {
    const mine = record ? 0 : ++loose;
    const self: Record<string, unknown> = new Proxy(
      {},
      {
        get(_, name) {
          if (name === 'visible') return shown[mine];
          return (...args: unknown[]) => {
            if (name === 'setVisible') shown[mine] = args[0] as boolean;
            // The last picture that was made is the outermost puff of dust.
            if (mine === loose && name === 'setPosition') place = args[0] as number;
            if (record && name === 'setVisible') visible = args[0] as boolean;
            if (record && name === 'setUniform')
              uniforms[args[0] as string] = Array.isArray(args[1]) ? [...args[1]] : (args[1] as number);
            return self;
          };
        },
      }
    );
    return self;
  };
  const scene = {
    scale: { width, height },
    add: { shader: () => thing(true), image: () => thing(false) },
  } as unknown as Phaser.Scene;
  const visitor = new Visitor(4, tempo);
  const rover = new Rover(surfaces[3], cargo([]), 1500);
  const view = livingClockwork(scene, rover, visitor);
  const light = (time: number, hour: number) =>
    ({
      aura: { x: 0, power: 0, hush: 0, gaze: false, busy: false },
      view: [0.8, 0.875, 0.1, 0.06],
      time,
      hour,
      day: 0,
      weight: (i: number) => Number(i === 0),
    }) as unknown as Light;
  view.draw(900, 0, 1, light(1, 19));
  return {
    visitor,
    rover,
    /** Where the last puff of dust hangs. */
    dust(age: number) {
      visitor.pose('descent', age);
      const sky = light(100 + age, 19);
      place = NaN;
      view.shine(rover.x - 500, 1, sky);
      view.draw(rover.x - 500, height * 0.7, 1, sky);
      return shown[loose] ? place : NaN;
    },
    show(kind: Appearance | undefined, age: number, time: number, hour = 19, at = 0.42) {
      if (kind) visitor.pose(kind, age);
      else visitor.kind = undefined;
      const sky = light(time, hour);
      view.shine(rover.x - at * width, 1, sky);
      return { visible, aura: sky.aura, uniforms: { ...uniforms } as Record<string, number[]> };
    },
  };
}
const feet = (legs: number[]) => [legs.slice(4, 6), legs.slice(12, 14)];

test('one foot always stands still, and both stand while it looks at you', () => {
  const { show } = stage();
  for (const kind of ['gaze', 'descent', 'greeting'] as const) {
    let before = feet(show(kind, 0, 100).uniforms['uLegs[0]']);
    for (let i = 1; i < tempo[kind] * 30; i++) {
      const now = feet(show(kind, i / 30, 100 + i / 30).uniforms['uLegs[0]']);
      const moved = now.map(([x, y], k) => Math.hypot(x - before[k][0], y - before[k][1]));
      expect(Math.min(...moved)).toBeLessThan(1e-9);
      if (kind === 'descent' && i / 30 > footfalls[3] + 0.1 && i / 30 < strides) expect(Math.max(...moved)).toBe(0);
      // Never faster than a foot can swing.
      expect(Math.max(...moved)).toBeLessThan(0.08);
      before = now;
    }
  }
});

test('no joint jumps, and every number stays finite', () => {
  for (const [w, h] of [
    [390, 844],
    [1280, 720],
    [3000, 300],
  ]) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[] | undefined;
      for (let i = 0; i < tempo[kind] * 30; i++) {
        const { uniforms } = show(kind, i / 30, 100 + i / 30);
        for (const value of Object.values(uniforms)) expect([value].flat().every(Number.isFinite)).toBe(true);
        const all = [...uniforms['uLegs[0]'], ...uniforms['uNeck[0]'], ...uniforms.uHull];
        if (last && kind !== 'ripple')
          for (let k = 0; k < all.length; k++) expect(Math.abs(all[k] - last[k])).toBeLessThan(0.1);
        last = all;
      }
    }
  }
});

test('its clock is in the picture when it looks, wherever you are, and shows the hour', () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1024, 768],
    [1280, 720],
    [2560, 1080],
  ]) {
    const { show } = stage(w, h);
    for (const at of [0.2, 0.42, 0.7]) {
      const { uniforms } = show('descent', 18, 100, 21.5, at);
      const neck = uniforms['uNeck[0]'],
        x = neck[6],
        y = neck[7];
      expect(Math.abs(x)).toBeLessThan((0.5 * w) / h);
      expect(Math.abs(y)).toBeLessThan(0.3);
      expect(uniforms.uHead[2]).toBeGreaterThan(0.9);
      expect(uniforms.uDial[0]).toBeCloseTo((21.5 / 12) * 2 * Math.PI);
      expect(uniforms.uDial[1]).toBeCloseTo(Math.PI);
    }
  }
});

test('Still holds one picture of each appearance and only fades it', () => {
  const { show, rover } = stage();
  for (const kind of kinds) {
    const early = show(kind, 1, 0).uniforms;
    rover.x += 40;
    const late = show(kind, tempo[kind] / 2, 0).uniforms;
    expect(Number(early.uShow)).toBeLessThan(Number(late.uShow));
    for (const name of ['uHull', 'uLegs[0]', 'uNeck[0]', 'uHead', 'uDial', 'uBeat', 'uMood'])
      expect(late[name]).toEqual(early[name]);
  }
  expect(show('descent', 18, 0).uniforms.uHead[2]).toBeGreaterThan(0.9);
});

test('it lets go of the sky when it has left', () => {
  const { show } = stage();
  expect(show('descent', 18, 100).visible).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible).toBe(false);
  expect(gone.aura.power).toBe(0);
  // On the widest screen nothing is left of it when the meeting ends.
  expect(stage(3840, 1080).show('descent', 36.9, 100).uniforms.uMood[2]).toBe(0);
  // On others it has walked out of the picture by then.
  const { uniforms } = show('descent', 35.2, 100);
  expect(uniforms.uHull[0] + 0.7 * uniforms.uHull[2]).toBeLessThan(-0.5 * (1280 / 720));
});

test('its neck has one length on every screen, wherever you are, and never snaps', () => {
  for (const [w, h] of [
    [390, 844],
    [1280, 720],
    [2560, 1080],
    [3840, 1080],
  ])
    for (const at of [0.2, 0.36, 0.42, 0.56, 0.7]) {
      const { show } = stage(w, h);
      let last: number[] | undefined;
      for (let age = 4; age < 34; age += 1 / 60) {
        const { uniforms } = show('descent', age, 100 + age, 19, at),
          n = uniforms['uNeck[0]'],
          size = uniforms.uHull[2];
        const curve: number[] = [];
        for (let i = 0; i <= 60; i++) {
          const u = i / 60,
            v = 1 - u;
          for (const k of [0, 1])
            curve.push(
              (v ** 3 * n[k] + 3 * v * v * u * n[k + 2] + 3 * v * u * u * n[k + 4] + u ** 3 * n[k + 6]) / size
            );
        }
        let sum = 0;
        for (let i = 2; i < curve.length; i += 2)
          sum += Math.hypot(curve[i] - curve[i - 2], curve[i + 1] - curve[i - 1]);
        expect(Math.abs(sum - 0.66)).toBeLessThan(0.02);
        // Within one frame no part of it moves further than a fifth of its own thickness.
        if (last) for (let i = 0; i < curve.length; i++) expect(Math.abs(curve[i] - last[i])).toBeLessThan(0.025);
        last = curve;
      }
    }
});

test('dust stays where the foot came down', () => {
  const { dust } = stage(3840, 1080);
  for (const at of [footfalls[2], footfalls[4]]) {
    dust(at - 0.01);
    // It spreads to its own side, and never follows the leg back.
    let before = dust(at + 0.02);
    for (let age = at + 0.05; age < at + 1.5; age += 0.05) {
      const now = dust(age);
      expect(now).toBeGreaterThanOrEqual(before);
      before = now;
    }
  }
});
