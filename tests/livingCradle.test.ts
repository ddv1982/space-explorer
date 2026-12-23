import { expect, test } from 'bun:test';
import { arrives, leaves, looks, returns, slips } from '../src/config/wonders/cloudRay';
import { wonderStage } from './helpers/wonderStage';

const { livingCradle } = await import('../src/scenes/surface/wonders/livingCradle');
const tempo = { ripple: 11, gaze: 32, descent: 43, greeting: 19, met: looks + 4 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const animals = ['gaze', 'descent', 'greeting'] as const;
const names = ['uFrame', 'uMood', 'uBody', 'uAhead', 'uSide', 'uUp', 'uTail', 'uGlow', 'uSun', 'uQuad'];
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingCradle }, 13, width, height);
const screens = [
  [320, 1280],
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
type Shown = { layers: { visible: boolean; uniforms: Numbers }[] };
// A shader that has not been needed yet has no numbers.
const none = Object.fromEntries(names.map((name) => [name, [0, 0, 0, 0]]));
const both = ({ layers }: Shown) => layers.map(({ uniforms }) => ({ ...none, ...uniforms }));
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
/** Left, right and top of what the shader paints: the edges of the wings, the horns and the tail. */
function reach({ uBody, uAhead, uSide, uUp, uTail }: Numbers) {
  const x: number[] = [],
    y: number[] = [];
  for (let s = -1; s <= 1; s += 0.05) {
    const a = Math.abs(s);
    const horn = 0.19 * Math.sqrt(Math.max(0, 1 - ((a - 0.16) / 0.05) ** 2));
    for (const f of [0.36 - 0.58 * a ** 1.7 + horn, -0.5 + 0.44 * Math.sqrt(a) - 0.16 * a * a]) {
      const bend = uAhead[3] * s * s + uSide[3] * s ** 4;
      x.push(uAhead[0] * f + uSide[0] * s + uUp[0] * bend);
      y.push(uAhead[1] * f + uSide[1] * s + uUp[1] * bend);
    }
  }
  x.push(uTail[2]);
  y.push(uTail[3]);
  return [
    uBody[0] + uBody[2] * Math.min(...x),
    uBody[0] + uBody[2] * Math.max(...x),
    uBody[1] + uBody[2] * Math.max(...y),
  ];
}

test('both are whole in the picture and below the buttons, also while you fly and the painting moves', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1])
      for (const pace of [-0.05, 0.05])
        for (const kind of animals) {
          const { rover, show, sight } = stage(w, h);
          rover.direction = way;
          for (let age = 0.1; age < tempo[kind]; age += 0.37) {
            sight.view = crop(w, h, Math.max(0, Math.min(1, (pace < 0 ? 0.9 : 0.1) + pace * age)));
            const [mother, calf] = both(show(kind, age, 100 + age));
            // She comes from behind you, and the shader fades her in the light at the end.
            const [west, east, top] = reach(mother);
            expect(top).toBeLessThan(roof(w, h) + 0.012);
            if (kind !== 'descent' || (age > arrives && age < leaves))
              expect(Math.max(-west, east)).toBeLessThan((0.5 * w) / h + 0.004);
            if (!calf.uBody[3]) continue;
            const small = reach(calf);
            expect(small[2]).toBeLessThan(roof(w, h) + 0.012);
            if (kind !== 'greeting') expect(Math.max(-small[0], small[1])).toBeLessThan((0.5 * w) / h + 0.004);
          }
        }
});

test('the picture of the calf is large enough for all of it', () => {
  for (const [w, h] of [screens[1], screens[6]]) {
    const { show } = stage(w, h);
    for (const kind of animals)
      for (let age = 0.1; age < tempo[kind]; age += 0.21) {
        const calf = both(show(kind, age, 100 + age))[1];
        if (!calf.uBody[3]) continue;
        const [west, east, top] = reach(calf);
        expect(west).toBeGreaterThan(calf.uQuad[0] - 0.5 * calf.uQuad[2]);
        expect(east).toBeLessThan(calf.uQuad[0] + 0.5 * calf.uQuad[2]);
        expect(top).toBeLessThan(calf.uQuad[1] + 0.5 * calf.uQuad[3]);
      }
  }
});

test('first a cloud, then somebody in it, then a cloud again', () => {
  const { show } = stage();
  const cloud = (age: number) => both(show('gaze', age, 100 + age))[0].uGlow[3];
  for (const age of [2, 8, 29.5]) expect(cloud(age)).toBeGreaterThan(0.95);
  for (const age of [14, 18, 23]) expect(cloud(age)).toBe(0);
});

test('she looks at you before the calf comes out, and it goes twice round your ship and home', () => {
  const { show } = stage();
  const at = (age: number) => both(show('descent', age, 100 + age));
  expect(at(looks + 2)[0].uGlow[2]).toBe(1);
  expect(at(slips - 0.1)[1].uBody[3]).toBe(0);
  expect(at(returns + 3.1)[1].uBody[3]).toBe(0);
  // Before the ship and behind it, twice, and each time from one side of it to the other. Also when you turn round.
  for (const turns of [false, true]) {
    const { rover, show } = stage(3840, 1080);
    const sides: Record<number, number[]> = { 9.5: [], 2.9: [] };
    let passes = 0,
      last = 0;
    for (let age = 0.1; age < returns + 3; age += 0.05) {
      if (turns && age > slips) rover.direction = -1;
      const at = turns && age > slips ? 0.58 : 0.42;
      const { depth, uniforms } = show('descent', age, 100 + age, 19, at).layers[1];
      if (!uniforms.uBody?.[3] || depth < 0 || age < slips + 3.4) continue;
      const side = uniforms.uBody[0] - ((at - 0.5) * 3840) / 1080;
      sides[depth].push(side);
      if (last && side * last < 0) passes++;
      last = side;
    }
    expect(passes).toBeGreaterThanOrEqual(3);
    for (const path of Object.values(sides)) {
      expect(Math.min(...path)).toBeLessThan(-0.1);
      expect(Math.max(...path)).toBeGreaterThan(0.1);
    }
  }
});

test('they are never below a low and wide window', () => {
  for (const at of [0.1, 0.5, 0.9]) {
    const { show, sight, resize } = stage(1280, 720);
    sight.view = crop(1280, 720, at);
    for (let age = 0.1; age < 16; age += 0.1) show('gaze', age, 100 + age);
    resize(3840, 480);
    sight.view = crop(3840, 480, at);
    for (const { uBody } of both(show('gaze', 16.1, 116.1))) expect(uBody[1]).toBeGreaterThan(-0.2);
    for (const share of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]) {
      sight.share = share;
      show(undefined, 0, 120);
      for (let age = 0.1; age < 19; age += 0.5)
        for (const { uBody } of both(show('greeting', age, 130 + age))) expect(uBody[1]).toBeGreaterThan(-0.1);
    }
  }
});

test('the calf does not follow the bumps in the road', () => {
  const { rover, show } = stage();
  const high = (age: number) => both(show('descent', age, 100 + age))[1].uBody[1];
  const lie = rover.y;
  for (let age = 16; age < 20; age += 0.1) high(age);
  const run = (bump: number) => {
    const other = stage();
    const path: number[] = [];
    for (let i = 0; i < 90; i++) {
      other.rover.y = lie + bump * Math.sin(i / 4);
      path.push(both(other.show('descent', 18 + i / 30, 100 + i / 30))[1].uBody[1]);
    }
    return path;
  };
  const flat = run(0),
    rough = run(14);
  for (let i = 0; i < 90; i++) expect(Math.abs(flat[i] - rough[i])).toBeLessThan(0.006);
});

test('its rings stay where they are when you turn', () => {
  const { rover, show } = stage();
  show('ripple', 0.1, 100);
  const before = show('ripple', 0.5, 100.4, 19, 0.42).layers[0].uniforms.uMood[1];
  rover.direction = -1;
  for (let age = 0.6; age < 3; age += 0.1)
    expect(show('ripple', age, 100 + age, 19, 0.42 + 0.05 * age).layers[0].uniforms.uMood[1]).toBeCloseTo(before, 6);
});

test('nothing jumps, and every number stays finite', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[][] = [];
      for (let i = 0; i < tempo[kind] * 60; i++) {
        const now = both(show(kind, i / 60, 100 + i / 60)).map((it) => {
          expect(names.every((name) => it[name].every(Number.isFinite))).toBe(true);
          const seen = it.uBody[3] > 0.02;
          return seen ? [...it.uBody, ...it.uAhead, ...it.uSide, ...it.uUp, ...it.uTail, ...it.uSun, it.uGlow[1]] : [];
        });
        if (i > 1)
          now.forEach((numbers, k) => {
            if (last[k].length) numbers.forEach((n, j) => expect(Math.abs(n - last[k][j])).toBeLessThan(0.12));
          });
        last = now;
      }
    }
  }
});

test('a window that changes a little does not throw them to another place', () => {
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
          let last: number[][] = [];
          for (let age = 0.1; age < Math.min(moment + 2, tempo[kind]); age += age > moment - 0.7 ? 1 / 30 : 0.5) {
            if (age > moment) {
              resize(wide, tall);
              rover.direction = -1;
            }
            sight.view = crop(age > moment ? wide : w, age > moment ? tall : h, at + 0.01 * age);
            const now = both(show(kind, age, 100 + age)).map((it) => (it.uBody[3] ? it.uBody.slice(0, 3) : []));
            if (age > moment - 0.1)
              now.forEach((body, k) => {
                if (last[k]?.length) body.forEach((n, i) => expect(Math.abs(n - last[k][i])).toBeLessThan(0.05));
              });
            last = now;
          }
        }
});

test('when you turn the phone she stays on the same side, and when you turn it back she is where she was', () => {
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
          const [{ uBody, uAhead }] = both(show('gaze', age, 100 + age));
          return [(uBody[0] * tall) / wide, Math.sign(uAhead[0])];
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

test('she comes back from the edge when you turn the phone while you left her behind', () => {
  for (const way of [1, -1]) {
    const { rover, show, sight, resize } = stage(390, 844);
    rover.direction = way;
    const pose = (w: number, h: number, at: number, age: number) => {
      resize(w, h);
      sight.view = crop(w, h, way > 0 ? at : 1 - at);
      return (way * both(show('gaze', age, 100 + age))[0].uBody[0]) / (w / h);
    };
    for (let age = 0.1; age < 12; age += 0.1) pose(390, 844, 0.2 + 0.03 * age, age);
    pose(844, 390, 0.56, 12);
    expect(Math.abs(pose(844, 390, 0, 14))).toBeLessThan(0.35);
    // And she does not cross over to your other side at the end of the painting.
    pose(390, 844, 0.25, 31);
    show(undefined, 0, 132);
    for (let age = 0.1; age < 12; age += 0.1) pose(390, 844, Math.max(0, 0.25 - 0.03 * age), age);
    expect(pose(390, 844, 0, 12)).toBeGreaterThan(-0.02);
    const after = pose(844, 390, 0, 12.03);
    expect(after).toBeGreaterThan(0.05);
    expect(after).toBeLessThan(0.36);
  }
});

test('while you drag the window they stay whole and never jump', () => {
  for (const kind of ['gaze', 'descent'] as const)
    for (const way of [1, -1])
      for (const at of [0.1, 0.4, 0.8]) {
        const { rover, show, sight, resize } = stage();
        rover.direction = way;
        sight.view = crop(1280, 720, at);
        show(kind, 1, 90);
        let last: number[][] = [];
        for (let i = 0; i <= 240; i++) {
          const w = 1280 - 4 * i;
          resize(w, 720);
          sight.view = crop(w, 720, at);
          const now = both(show(kind, 14 + i / 30, 100 + i / 30));
          const [west, east] = reach(now[0]);
          expect(Math.max(-west, east)).toBeLessThan((0.5 * w) / 720 + 0.004);
          now.forEach(({ uBody }, k) => {
            if (uBody[3] && last[k]?.[3])
              for (const j of [0, 2]) expect(Math.abs(uBody[j] - last[k][j])).toBeLessThan(0.04);
          });
          last = now.map(({ uBody }) => uBody);
        }
      }
});

test('they keep a size in a window that is hardly there', () => {
  const { show } = stage(800, 120);
  for (const kind of animals)
    for (let age = 0.1; age < tempo[kind]; age += 0.5)
      for (const { uBody, uQuad } of both(show(kind, age, 100 + age)))
        if (uBody[3]) {
          expect(uBody[2]).toBeGreaterThan(0.004);
          expect(uQuad[2]).toBeGreaterThan(0.01);
        }
});

test('Still holds one picture of each appearance and only fades it', () => {
  for (const kind of kinds) {
    const { show, rover, sight } = stage();
    const early = both(show(kind, 1, 0));
    rover.x += 1960;
    rover.direction = -1;
    sight.zoom = 0.75;
    if (kind !== 'gaze') sight.view = [0.8, 0.875, 0.18, 0.06];
    const late = both(show(kind, tempo[kind] / 2, 0, 19, 0.6));
    late.forEach((it, i) => {
      if (!it.uSun[3]) return;
      expect(early[i].uSun[3]).toBeLessThan(it.uSun[3]);
      early[i].uSun[3] = it.uSun[3];
      for (const name of names) expect(it[name]).toEqual(early[i][name]);
    });
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.03, tempo[kind] - 0.02]) {
      const shown = show(kind, age, 100);
      const [mother, calf] = both(shown);
      const { uMood, uBody } = mother;
      expect(uMood[0] + uMood[3] + uBody[3] + calf.uBody[3]).toBeLessThan(0.02);
      expect(shown.aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', looks, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible || gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});
