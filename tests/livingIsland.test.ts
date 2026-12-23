import { expect, test } from 'bun:test';
import { arrives, leaves, looks, shares } from '../src/config/wonders/islandTurtle';
import { extent, westEdge } from '../src/systems/exploration/survey';
import { wonderStage } from './helpers/wonderStage';

const { livingIsland } = await import('../src/scenes/surface/wonders/livingIsland');
const tempo = { ripple: 11, gaze: 32, descent: 42, greeting: 20, met: looks + 4 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const animals = ['gaze', 'descent', 'greeting'] as const;
const axes = ['uAhead', 'uUp', 'uSide', 'uFront', 'uHind'];
const names = [...axes, 'uBody', 'uGlow', 'uMood', 'uLamp'];
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingIsland }, 10, width, height);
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
/** Where the buttons end, from the middle of the screen. */
const roof = (w: number, h: number) => 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h;
/** The part of the painting in view on a screen, as in light.ts: `at` is its left side, `limit` the inset at the top. */
function crop(w: number, h: number, at: number, limit = 1) {
  const cover = Math.max(w / 2, h) * 1.12 * 1.02;
  const wide = w / (2 * cover),
    tall = h / cover,
    top = Math.min((1 - tall) / 2, limit);
  return [wide, tall, at * (1 - wide), 1 - tall - top];
}
/** Its outline on the screen, as the shader builds it: shell, spires, head, tail, and both sides of every flipper. */
function outline(uniforms: Record<string, number[]>) {
  const { uBody, uAhead, uUp, uSide, uFront, uHind, uGlow } = uniforms;
  const out = uGlow[3],
    points: number[][] = [];
  const add = (f: number, u: number, o: number) =>
    points.push([0, 1].map((i) => uBody[i] + uBody[2] * (uAhead[i] * f + uUp[i] * u + uSide[i] * o)));
  for (let a = 0; a < 6.3; a += 0.3) {
    add(1.05 * Math.cos(a), 0, 0.85 * Math.sin(a));
    add(0.7 * Math.cos(a), 0.36, 0.56 * Math.sin(a));
  }
  // The highest spires and the end of its tail.
  add(-0.05, 1.13, 0);
  add(0.4, 0.9, 0.1);
  add(-0.7, 0.85, 0.2);
  add(-1.32, -0.03, 0);
  const face = uAhead[3],
    long = 0.32;
  add(0.72 + 0.58 * out + long * Math.cos(face), 0.05 + 0.25 * uUp[3] + 0.1, 0.12 * face + long * Math.sin(face));
  for (const [pose, x, z, much, wide, bow] of [
    [uFront, 0.56, 0.55, 1.2, 0.31, 0.6],
    [uHind, -0.7, 0.42, 0.6, 0.23, 0.25],
  ] as const)
    for (const side of [1, -1]) {
      const [up, sweep] = side > 0 ? pose : pose.slice(2);
      const size = much * (0.45 + 0.55 * out);
      const arm = (lift: number, back: number) => [
        -Math.sin(back) * Math.cos(lift),
        Math.sin(lift),
        side * Math.cos(back) * Math.cos(lift),
      ];
      const a = arm(up, sweep),
        b = arm(1.3 * up, sweep + bow);
      for (let u = 0; u <= 1; u += 0.1)
        for (const edge of [-1, 1]) {
          const along = [0, 1, 2].map((i) => a[i] * size * 0.5 * (2 * u - u * u) + b[i] * size * 0.68 * u * u);
          const broad = edge * wide * Math.sqrt(1 - u ** 6) * (1 - 0.5 * u);
          add(x + along[0] + broad * Math.cos(sweep), along[1] - 0.06, side * z + along[2]);
        }
    }
  return points;
}
const far = (points: number[][]) => Math.max(...points.map(([x]) => Math.abs(x)));
const high = (points: number[][]) => Math.max(...points.map(([, y]) => y));

test('it is whole in the picture and below the buttons, also while you drive and the painting moves', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1])
      for (const pace of [-0.05, -0.015, 0, 0.015, 0.05])
        for (const from of [0.1, 0.5])
          for (const kind of animals) {
            const { rover, show, sight } = stage(w, h);
            rover.direction = way;
            for (let age = 0.1; age < tempo[kind]; age += 0.61) {
              const at = pace < 0 ? 1 - from : from;
              sight.view = crop(w, h, Math.max(0, Math.min(1, at + pace * age)));
              const { uniforms } = show(kind, age, 100 + age);
              if (!uniforms.uBody[3]) continue;
              const points = outline(uniforms);
              expect(far(points)).toBeLessThan((0.5 * w) / h);
              expect(high(points)).toBeLessThan(roof(w, h));
            }
          }
});

test('beside you it stays above the road', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (let age = arrives; age < leaves; age += 0.2) {
      const [, y, size] = show('descent', age, 100 + age).uniforms.uBody;
      expect(y - 0.45 * size).toBeGreaterThan(-0.2);
      // Its head is higher than the highest hill beside the road.
      expect(y).toBeGreaterThan(0.05);
    }
  }
});

test('it looks at you first, and its crystals light up after that', () => {
  const { show } = stage();
  const at = (kind: 'gaze' | 'descent', age: number) => show(kind, age, 100).uniforms;
  expect(at('gaze', 7).uGlow[3]).toBe(0);
  expect(at('gaze', 7).uGlow[1]).toBe(0);
  expect(at('gaze', 17).uGlow[3]).toBe(1);
  expect(at('gaze', 17).uGlow[1]).toBe(1);
  expect(at('descent', looks + 3).uGlow[1]).toBe(1);
  expect(at('descent', shares).uGlow[0]).toBeLessThan(0.21);
  expect(at('descent', shares + 5).uGlow[0]).toBe(1);
});

test('the loose stones rise after it looked at you, and lie down again', () => {
  const { loose } = stage();
  expect(loose(shares - 1)).toBeNaN();
  expect(loose(shares + 6)).not.toBeNaN();
  expect(loose(41.5)).toBeNaN();
});

test('the loose stones stay where they are when you drive over the seam of the world', () => {
  const { rover, loose } = stage();
  const at = (x: number) => {
    rover.x = x;
    return loose(shares + 6);
  };
  rover.x = extent - 700;
  loose(shares - 1);
  const before = at(extent - 1);
  expect(Math.abs(at(westEdge) - before)).toBeLessThan(5);
});

test('you can see every appearance', () => {
  const { show } = stage();
  expect(show('ripple', 5, 100).uniforms.uMood[2]).toBe(1);
  for (const kind of animals) {
    const { visible, uniforms } = show(kind, tempo[kind] / 2, 100);
    expect(visible).toBe(true);
    expect(uniforms.uBody[3]).toBe(1);
    expect(uniforms.uSide[3]).toBe(1);
  }
});

test('a window that changes a little does not throw it to another place', () => {
  for (const [w, h, wide, tall] of [
    [1280, 720, 1281, 720],
    [390, 844, 391, 844],
    [840, 479, 840, 480],
    [841, 480, 840, 480],
  ])
    for (const kind of animals)
      for (const moment of [4, 8, 13, 17, 23, 34])
        for (const from of [0.1, 0.4, 0.7]) {
          const { rover, show, sight, resize } = stage(w, h);
          let last: number[] | undefined,
            seen = 0;
          for (let age = 0.1; age < Math.min(moment + 2, tempo[kind]); age += age > moment - 0.7 ? 1 / 30 : 0.5) {
            if (age > moment) {
              resize(wide, tall);
              rover.direction = -1;
            }
            sight.view = crop(age > moment ? wide : w, age > moment ? tall : h, from + 0.01 * age);
            const { uniforms } = show(kind, age, 100 + age);
            const now = outline(uniforms).flat();
            // It may only choose another place while you cannot see it.
            if (last && age > moment - 0.1 && seen > 0.02 && uniforms.uBody[3] > 0.02)
              expect(Math.max(...now.map((value, i) => Math.abs(value - last![i])))).toBeLessThan(0.04);
            last = now;
            seen = uniforms.uBody[3];
          }
        }
});

test('a window that changes at once does not turn it round or throw it across the picture', () => {
  for (const kind of animals)
    for (const [w, h] of [
      [1120, 720],
      [1000, 720],
      [1280, 600],
      [390, 844],
    ]) {
      const { rover, show, sight, resize } = stage(1280, 720);
      sight.view = crop(1280, 720, 0.4, 0.018);
      for (let age = 0.1; age < 12; age += 0.1) show(kind, age, 100 + age);
      const before = show(kind, 12, 112).uniforms;
      rover.direction = -1;
      resize(w, h);
      sight.view = crop(w, h, 0.4, 0.018);
      const after = show(kind, 12.03, 112.03).uniforms;
      expect(Math.sign(after.uAhead[0])).toBe(Math.sign(before.uAhead[0]));
      expect(Math.abs(after.uBody[0] / (w / h) - before.uBody[0] / (1280 / 720))).toBeLessThan(0.12);
      expect(far(outline(after))).toBeLessThan((0.5 * w) / h);
    }
});

test('when you turn the phone it stays on the same side of you', () => {
  for (const way of [1, -1])
    for (const at of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const { rover, show, sight, resize } = stage(390, 844);
      rover.direction = way;
      sight.view = crop(390, 844, at, 0.018);
      for (let age = 0.1; age < 18; age += 0.1) show('gaze', age, 100 + age);
      const before = show('gaze', 18, 118).uniforms.uBody[0] / (390 / 844);
      resize(844, 390);
      sight.view = crop(844, 390, at, 0.018);
      const after = show('gaze', 18.03, 118.03).uniforms.uBody[0] / (844 / 390);
      expect(Math.abs(after - before)).toBeLessThan(0.05);
    }
});

test('when you turn the phone and turn it back it is where it was', () => {
  for (const way of [1, -1])
    for (const at of [0.1, 0.5, 0.9]) {
      const { rover, show, sight, resize } = stage(844, 390);
      rover.direction = way;
      const pose = (w: number, h: number, age: number) => {
        resize(w, h);
        sight.view = crop(w, h, at, 0.018);
        return show('gaze', age, 100 + age).uniforms.uBody[0];
      };
      for (let age = 0.1; age < 18; age += 0.1) pose(844, 390, age);
      const before = pose(844, 390, 18);
      pose(390, 844, 18.5);
      expect(pose(844, 390, 19)).toBeCloseTo(before, 2);
    }
});

test('it comes back from the edge when you turn the phone while you left it behind', () => {
  for (const way of [1, -1]) {
    const { rover, show, sight, resize } = stage(390, 844);
    rover.direction = way;
    const pose = (w: number, h: number, at: number, age: number) => {
      resize(w, h);
      sight.view = crop(w, h, way > 0 ? at : 1 - at, 0.018);
      const { uBody } = show('gaze', age, 100 + age).uniforms;
      return Math.abs(uBody[0] / (w / h));
    };
    // You drive on until it is far out of the picture, turn the phone, and drive back.
    for (let age = 0.1; age < 12; age += 0.1) pose(390, 844, 0.2 + 0.03 * age, age);
    for (let age = 12; age < 14; age += 0.1) pose(844, 390, 0.56, age);
    let last = 1;
    for (let age = 14; age < 26; age += 0.1)
      last = Math.min(last, pose(844, 390, Math.max(0, 0.56 - 0.08 * (age - 14)), age));
    expect(last).toBeLessThan(0.3);
  }
});

test('when you left it behind and turn the phone it does not cross over to your other side', () => {
  for (const way of [1, -1]) {
    const { rover, show, sight, resize } = stage(390, 844);
    rover.direction = way;
    const pose = (w: number, h: number, at: number, age: number) => {
      resize(w, h);
      sight.view = crop(w, h, way > 0 ? at : 1 - at, 0.018);
      return (way * show('gaze', age, 100 + age).uniforms.uBody[0]) / (w / h);
    };
    // It is ahead of you, and you turn round and leave it out of sight, up to the end of the painting.
    for (let age = 0.1; age < 12; age += 0.1) pose(390, 844, Math.max(0, 0.25 - 0.03 * age), age);
    expect(pose(390, 844, 0, 12)).toBeGreaterThan(0.1);
    const after = pose(844, 390, 0, 12.03);
    expect(after).toBeGreaterThan(0.1);
    // Well inside the picture, not at its edge.
    expect(after).toBeLessThan(0.33);
  }
});

test('it keeps a size in a window that is hardly there', () => {
  const { show } = stage(800, 120);
  for (const kind of animals)
    for (let age = 0.1; age < tempo[kind]; age += 0.5)
      expect(show(kind, age, 100 + age).uniforms.uBody[2]).toBeGreaterThan(0);
});

test('nothing jumps, and every number stays finite', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[] | undefined,
        from = NaN;
      for (let i = 0; i < tempo[kind] * 30; i++) {
        const { uniforms, aura } = show(kind, i / 30, 100 + i / 30);
        // Song and light follow it.
        if (aura.power > 0.03 && from >= 0) expect(Math.abs(aura.x - from)).toBeLessThan(0.05);
        from = aura.power > 0.03 ? aura.x : NaN;
        for (const value of Object.values(uniforms)) expect([value].flat().every(Number.isFinite)).toBe(true);
        const all = [
          ...axes.flatMap((name) => uniforms[name]),
          ...uniforms.uGlow,
          ...uniforms.uBody,
          uniforms.uMood[0],
        ];
        if (last && uniforms.uBody[3] > 0)
          for (let k = 0; k < all.length; k++) expect(Math.abs(all[k] - last[k])).toBeLessThan(0.05);
        last = i ? all : undefined;
      }
    }
  }
});

test('Still holds one picture of each appearance and only fades it', () => {
  for (const kind of kinds) {
    const { show, rover, sight } = stage();
    const early = show(kind, 1, 0);
    rover.x += 1960;
    rover.direction = -1;
    sight.zoom = 0.75;
    // The painting moves on. Only an island in it goes along.
    if (kind !== 'gaze') sight.view = [0.8, 0.875, 0.18, 0.06];
    const late = show(kind, tempo[kind] / 2, 0, 19, 0.6);
    expect(early.uniforms.uSide[3]).toBeLessThan(late.uniforms.uSide[3]);
    early.uniforms.uSide[3] = late.uniforms.uSide[3];
    for (const name of names) expect(late.uniforms[name]).toEqual(early.uniforms[name]);
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.05, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      const { uMood, uBody } = uniforms;
      expect(uMood[0] + uMood[2] + uBody[3]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', shares + 3, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible || gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});

test('a window that you drag narrower step by step always shows all of it', () => {
  for (const at of [0.1, 0.25, 0.42, 0.6, 0.8]) {
    const { show, sight, resize } = stage();
    for (let i = 0; i <= 240; i++) {
      const w = 1280 - 4 * i;
      resize(w, 720);
      sight.view = crop(w, 720, at, 0.018);
      const { uniforms } = show('gaze', 12 + i / 30, 100 + i / 30);
      expect(uniforms.uBody[3]).toBe(1);
      expect(far(outline(uniforms))).toBeLessThan((0.5 * w) / 720 + 0.01);
    }
  }
});

test('in flight it glides down when a dragged window gets a second row of buttons', () => {
  for (const kind of ['descent', 'greeting'] as const) {
    const { show, sight, resize } = stage(930, 720);
    let last: number | undefined;
    for (let i = 0; i <= 130; i++) {
      const w = 930 - i;
      resize(w, 720);
      sight.view = crop(w, 720, 0.42, 0.018);
      const y = show(kind, 5 + i / 30, 100 + i / 30).uniforms.uBody[1];
      if (last !== undefined) expect(Math.abs(y - last)).toBeLessThan(0.02);
      last = y;
    }
  }
});

test('while you drag the window it never jumps where you can see it', () => {
  for (const kind of ['gaze', 'descent'] as const)
    for (const way of [1, -1])
      for (const at of [0.1, 0.35, 0.6, 0.85]) {
        const { rover, show, sight, resize } = stage(930, 720);
        rover.direction = way;
        sight.view = crop(930, 720, at, 0.018);
        show(kind, 1, 95);
        let last: number[] | undefined;
        for (let i = 0; i <= 200; i++) {
          const w = 930 - i;
          resize(w, 720);
          sight.view = crop(w, 720, at, 0.018);
          const now = show(kind, 5 + i / 30, 100 + i / 30).uniforms.uBody;
          if (last && last[3] > 0.02 && now[3] > 0.02)
            for (const k of [0, 1]) expect(Math.abs(now[k] - last[k])).toBeLessThan(0.025);
          last = now;
        }
      }
});

test('while it still fits in the picture it stays as it is when you drag the window', () => {
  for (const way of [1, -1])
    for (const at of [0.35, 0.6]) {
      const { rover, show, sight, resize } = stage(930, 720);
      rover.direction = way;
      sight.view = crop(930, 720, at, 0.018);
      show('gaze', 1, 89);
      show('gaze', 12, 100);
      // Wider, and then back again.
      for (let i = 0; i <= 250; i++) {
        const w = 930 + 4 * Math.min(i, 250 - i);
        resize(w, 720);
        sight.view = crop(w, 720, at, 0.018);
        expect(show('gaze', 12 + i / 30, 100 + i / 30).uniforms.uBody[3]).toBeGreaterThan(0.9);
      }
    }
});

test('when you let go of the window it is as whole in the picture as if you had come with that window', () => {
  for (const [w0, h0, w1, h1] of [
    [1280, 720, 320, 720],
    [640, 720, 320, 720],
    [930, 720, 730, 720],
    [840, 720, 800, 720],
    [1200, 600, 1800, 600],
    [1024, 768, 640, 500],
    [880, 480, 320, 480],
    [1280, 720, 1280, 970],
  ])
    for (const way of [1, -1])
      for (let at = 0; at <= 1; at += 0.07) {
        // The paintings change while you drag, as they do where two of them meet.
        const share = (far: number) => [1 - far * (at > 0.5 ? 1 : 0), far * (at > 0.5 ? 1 : 0), 0];
        const { rover, show, sight, resize } = stage(w0, h0);
        const pose = (it: { sight: typeof sight; show: typeof show }, w: number, h: number, far: number, i: number) => {
          it.sight.share = share(far);
          it.sight.view = crop(w, h, at, 0.018);
          return it.show('gaze', 10 + i / 30, 100 + i / 30).uniforms;
        };
        rover.direction = way;
        const steps = Math.max(Math.abs(w1 - w0), Math.abs(h1 - h0)) / 5;
        let now: Record<string, number[]> = {};
        for (let i = 0; i <= 300; i++) {
          const far = Math.min(1, i / steps);
          const w = Math.round(w0 + (w1 - w0) * far),
            h = Math.round(h0 + (h1 - h0) * far);
          resize(w, h);
          now = pose({ sight, show }, w, h, far, i);
        }
        const come = stage(w1, h1);
        come.rover.direction = way;
        const other = pose(come, w1, h1, 1, 300);
        const far = (u: typeof now) => Math.max(...outline(u).map(([x]) => Math.abs(x)));
        expect(now.uBody[3]).toBeGreaterThan(other.uBody[3] - 0.1);
        expect(far(now)).toBeLessThan(Math.max((0.5 * w1) / h1 + 0.025, far(other) + 0.01));
      }
});
