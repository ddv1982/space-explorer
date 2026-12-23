import { expect, test } from 'bun:test';
import { leaves, looks, rises, shares, waves } from '../src/config/wonders/mirrorNautilus';
import { wonderStage } from './helpers/wonderStage';

const { livingMirror } = await import('../src/scenes/surface/wonders/livingMirror');
const tempo = { ripple: 11, gaze: 30, descent: 41, greeting: 19, met: looks + 4 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const animals = ['gaze', 'descent', 'greeting'] as const;
const names = ['uMood', 'uBody', 'uTwin', 'uGlow', 'uArms', 'uSun'];
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingMirror }, 12, width, height);
const screens = [
  [320, 568],
  [390, 844],
  [768, 1024],
  [840, 480],
  [568, 320],
  [844, 390],
  [1280, 720],
  [3840, 1080],
];
type Numbers = Record<string, number[]>;
/** Where the buttons end, from the middle of the screen. */
const roof = (w: number, h: number) => 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h;
/** The part of the painting in view on a screen, as in light.ts: `at` is its left side. */
function crop(w: number, h: number, at: number) {
  const cover = Math.max(w / 2, h) * 1.12 * 1.02;
  const wide = w / (2 * cover),
    tall = h / cover,
    top = Math.min((1 - tall) / 2, 0.018);
  return [wide, tall, at * (1 - wide), 1 - tall - top];
}
/** Its sides and its top. What its shell takes behind the middle, and its arms before it, measured in pictures. */
const sides = ({ uBody, uGlow }: Numbers) => [-0.76, 1.68].map((x) => uBody[0] + uGlow[3] * uBody[2] * x);
const far = (u: Numbers) => Math.max(...sides(u).map(Math.abs));
const high = ({ uBody }: Numbers) => uBody[1] + uBody[2] * (uBody[3] + 1);

test('it is whole in the picture and below the buttons, also while you fly and the painting moves', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1])
      for (const pace of [-0.05, 0, 0.05])
        for (const from of [0.1, 0.5])
          for (const kind of animals) {
            const { rover, show, sight } = stage(w, h);
            rover.direction = way;
            for (let age = 0.1; age < tempo[kind]; age += 0.43) {
              const at = pace < 0 ? 1 - from : from;
              sight.view = crop(w, h, Math.max(0, Math.min(1, at + pace * age)));
              const { uniforms } = show(kind, age, 100 + age);
              // During the meeting its reflection comes in from the side.
              if (kind !== 'descent' || age > rises) expect(far(uniforms)).toBeLessThan((0.5 * w) / h);
              if (uniforms.uTwin[1]) expect(high(uniforms)).toBeLessThan(roof(w, h));
            }
          }
});

test('it lies on the water, whatever the shape of the screen and wherever the water begins', () => {
  for (const [w, h] of screens)
    for (const floor of [0.62, 0.7, 0.78]) {
      const { show, sight } = stage(w, h);
      sight.floor = floor;
      sight.view = crop(w, h, 0.4);
      const at = (kind: (typeof animals)[number], age: number) => {
        show(kind, 0.1, 90);
        return show(kind, age, 90 + age).uniforms.uBody[1];
      };
      // The road is close to level here.
      const edge = 0.5 - floor;
      expect(Math.abs(at('gaze', 18) - edge)).toBeLessThan(0.03);
      expect(Math.abs(at('descent', 20) - edge + 0.022)).toBeLessThan(0.03);
      // Far away it lies between that and the horizon of the painting.
      const horizon = 0.5 - (0.478 - (1 - sight.view[1] - sight.view[3])) / sight.view[1];
      expect(at('greeting', 9)).toBeGreaterThan(edge - 0.03);
      expect(at('greeting', 9)).toBeLessThan(Math.max(edge, horizon) + 0.03);
    }
});

test('waves do not throw it up and down', () => {
  const { show, sight } = stage();
  let last = show('gaze', 10, 100).uniforms.uBody[1];
  for (let i = 1; i < 120; i++) {
    sight.floor = 0.7 + 0.03 * Math.sin(i / 4);
    const now = show('gaze', 10 + i / 30, 100 + i / 30).uniforms.uBody[1];
    expect(Math.abs(now - last)).toBeLessThan(0.0018);
    last = now;
  }
});

test('it stays on the water when you drive on in Still, and so do the rings', () => {
  for (const kind of ['ripple', ...animals] as const)
    for (const time of [0, 100]) {
      const { show, sight } = stage(3840, 1080);
      const at = (age: number) => show(kind, age, time && time + age).uniforms.uBody[1];
      sight.floor = 0.62;
      const before = at(1);
      sight.floor = 0.75;
      for (let age = 1; age < 6; age += 0.1) at(age);
      const share = kind === 'greeting' ? 0.4 : 1;
      expect(before - at(6)).toBeGreaterThan(0.12 * share);
    }
});

test('its rings stay where they are when you turn', () => {
  const { rover, show } = stage();
  show('ripple', 0.1, 100);
  const before = show('ripple', 0.5, 100.4, 19, 0.42).uniforms.uMood[1];
  rover.direction = -1;
  for (let age = 0.6; age < 3; age += 0.1)
    expect(show('ripple', age, 100 + age, 19, 0.42 + 0.05 * age).uniforms.uMood[1]).toBeCloseTo(before, 6);
});

test('its reflection is there first and stays longest', () => {
  const { show } = stage();
  const at = (kind: 'gaze' | 'descent', age: number) => show(kind, age, 100 + age).uniforms;
  for (const age of [7, 11, 27]) {
    expect(at('gaze', age).uTwin[1]).toBe(0);
    expect(at('gaze', age).uTwin[2]).toBeGreaterThan(0.8);
  }
  expect(at('gaze', 18).uTwin[1]).toBe(1);
  expect(at('descent', rises - 1).uTwin[1]).toBe(0);
  expect(at('descent', rises - 1).uTwin[2]).toBe(1);
  expect(at('descent', leaves + 5).uTwin[1]).toBe(0);
  expect(at('descent', leaves + 5).uTwin[2]).toBe(1);
});

test('it comes up from under the water and goes back there, without a hole in between', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const age of [rises + 0.03, leaves + 4.45]) {
      const { uBody, uTwin } = show('descent', age, 100 + age).uniforms;
      expect(uTwin[1]).toBe(1);
      expect(uBody[3] + 1).toBeLessThan(0);
    }
    const { uBody, uTwin } = show('descent', 20, 120).uniforms;
    expect(uBody[3]).toBeCloseTo(uTwin[0], 5);
  }
});

test('the reflection waves before it does', () => {
  const { show } = stage();
  const at = (age: number) => show('descent', age, 100 + age).uniforms.uArms;
  expect(at(waves + 1.4)[1]).toBe(1);
  expect(at(waves + 1.4)[0]).toBe(0);
  expect(at(waves + 3.4)[0]).toBeGreaterThan(0.9);
  // And once more when it is alone again.
  expect(at(leaves + 6)[1]).toBe(1);
  expect(at(leaves + 6)[0]).toBe(0);
});

test('it looks at you first, and after that its shell fills with light', () => {
  const { show } = stage();
  const at = (age: number) => show('descent', age, 100 + age).uniforms.uGlow;
  expect(at(looks + 2)[2]).toBe(1);
  expect(at(shares)[0]).toBe(0);
  let last = 0;
  for (let age = shares; age < shares + 8; age += 0.2) {
    expect(at(age)[0]).toBeGreaterThanOrEqual(last);
    last = at(age)[0];
  }
  expect(at(shares + 8)[0]).toBe(1);
  expect(at(leaves + 4)[0]).toBe(0);
});

test('nothing jumps, and every number stays finite', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[] | undefined,
        from = NaN;
      for (let i = 0; i < tempo[kind] * 30; i++) {
        const { uniforms, aura } = show(kind, i / 30, 100 + i / 30);
        if (aura.power > 0.03 && from >= 0) expect(Math.abs(aura.x - from)).toBeLessThan(0.05);
        from = aura.power > 0.03 ? aura.x : NaN;
        const { uMood, uBody, uTwin, uGlow, uArms, uSun } = uniforms;
        const all = [...uBody, uTwin[0], uTwin[2], ...uGlow, ...uArms, ...uSun, uMood[0], uMood[1], uMood[3]];
        expect([...all, ...uTwin, ...uMood].every(Number.isFinite)).toBe(true);
        if (last) for (let k = 0; k < all.length; k++) expect(Math.abs(all[k] - last[k])).toBeLessThan(0.1);
        last = i ? all : undefined;
      }
    }
  }
});

test('a window that changes a little does not throw it to another place', () => {
  for (const [w, h, wide, tall] of [
    [1280, 720, 1281, 720],
    [390, 844, 391, 844],
    [840, 479, 840, 480],
    [841, 480, 840, 480],
    [841, 720, 840, 720],
  ])
    for (const kind of animals)
      for (const moment of [4, 8, 13, 17, 23, 34])
        for (const at of [0.1, 0.7]) {
          const { rover, show, sight, resize } = stage(w, h);
          let last: number[] | undefined;
          for (let age = 0.1; age < Math.min(moment + 2, tempo[kind]); age += age > moment - 0.7 ? 1 / 30 : 0.5) {
            if (age > moment) {
              resize(wide, tall);
              rover.direction = -1;
            }
            sight.view = crop(age > moment ? wide : w, age > moment ? tall : h, at + 0.01 * age);
            const { uniforms } = show(kind, age, 100 + age);
            const now = [...sides(uniforms), high(uniforms)];
            if (last && age > moment - 0.1)
              for (let i = 0; i < 3; i++) expect(Math.abs(now[i] - last[i])).toBeLessThan(0.05);
            last = now;
          }
        }
});

test('when you turn the phone it stays on the same side, and when you turn it back it is where it was', () => {
  for (const [w, h] of [
    [390, 844],
    [844, 390],
  ])
    for (const way of [1, -1])
      for (const at of [0.1, 0.5, 0.9]) {
        const { rover, show, sight, resize } = stage(w, h);
        rover.direction = way;
        const pose = (wide: number, tall: number, age: number) => {
          resize(wide, tall);
          sight.view = crop(wide, tall, at);
          const { uBody, uGlow } = show('gaze', age, 100 + age).uniforms;
          return [(uBody[0] * tall) / wide, uGlow[3]];
        };
        for (let age = 0.1; age < 18; age += 0.1) pose(w, h, age);
        const [before, face] = pose(w, h, 18);
        rover.direction = -way;
        const [turned, still] = pose(h, w, 18.03);
        expect(turned * before).toBeGreaterThan(-0.001);
        expect(still).toBe(face);
        expect(pose(w, h, 19)[0]).toBeCloseTo(before, 2);
      }
});

test('it comes back from the edge when you turn the phone while you left it behind', () => {
  for (const way of [1, -1]) {
    const { rover, show, sight, resize } = stage(390, 844);
    rover.direction = way;
    const pose = (w: number, h: number, at: number, age: number) => {
      resize(w, h);
      sight.view = crop(w, h, way > 0 ? at : 1 - at);
      return (way * show('gaze', age, 100 + age).uniforms.uBody[0]) / (w / h);
    };
    for (let age = 0.1; age < 12; age += 0.1) pose(390, 844, 0.2 + 0.03 * age, age);
    pose(844, 390, 0.56, 12);
    expect(Math.abs(pose(844, 390, 0, 14))).toBeLessThan(0.3);
    // And it does not cross over to your other side at the end of the painting.
    pose(390, 844, 0.25, 29);
    show(undefined, 0, 130);
    for (let age = 0.1; age < 12; age += 0.1) pose(390, 844, Math.max(0, 0.25 - 0.03 * age), age);
    expect(pose(390, 844, 0, 12)).toBeGreaterThan(0.05);
    const after = pose(844, 390, 0, 12.03);
    expect(after).toBeGreaterThan(0.05);
    expect(after).toBeLessThan(0.33);
  }
});

test('while you drag the window it stays whole and never jumps', () => {
  for (const kind of ['gaze', 'descent'] as const)
    for (const way of [1, -1])
      for (const at of [0.1, 0.4, 0.8]) {
        const { rover, show, sight, resize } = stage();
        rover.direction = way;
        sight.view = crop(1280, 720, at);
        show(kind, 1, 90);
        let last: number[] | undefined;
        for (let i = 0; i <= 240; i++) {
          const w = 1280 - 4 * i;
          resize(w, 720);
          sight.view = crop(w, 720, at);
          const { uniforms } = show(kind, 12 + i / 30, 100 + i / 30);
          expect(far(uniforms)).toBeLessThan((0.5 * w) / 720 + 0.002);
          if (last) for (const k of [0, 2]) expect(Math.abs(uniforms.uBody[k] - last[k])).toBeLessThan(0.02);
          last = uniforms.uBody;
        }
      }
});

test('it keeps a size in a window that is hardly there', () => {
  const { show } = stage(800, 120);
  for (const kind of animals)
    for (let age = 0.1; age < tempo[kind]; age += 0.5)
      expect(show(kind, age, 100 + age).uniforms.uBody[2]).toBeGreaterThan(0.03);
});

test('Still holds one picture of each appearance and only fades it', () => {
  for (const kind of kinds) {
    const { show, rover, sight } = stage();
    const early = show(kind, 1, 0);
    rover.x += 1960;
    rover.direction = -1;
    sight.zoom = 0.75;
    if (kind !== 'gaze') sight.view = [0.8, 0.875, 0.18, 0.06];
    const late = show(kind, tempo[kind] / 2, 0, 19, 0.6);
    expect(early.uniforms.uArms[3]).toBeLessThan(late.uniforms.uArms[3]);
    early.uniforms.uArms[3] = late.uniforms.uArms[3];
    // Only the water carries it.
    early.uniforms.uBody[1] = late.uniforms.uBody[1];
    for (const name of names) expect(late.uniforms[name]).toEqual(early.uniforms[name]);
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.03, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      const { uMood, uTwin, uArms } = uniforms;
      expect(uMood[0] + uMood[3] + uTwin[1] + uTwin[2] + uArms[2]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', shares + 7, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible || gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});
