import { expect, test } from 'bun:test';
import { glides, leaves, looks, shares } from '../src/config/wonders/leafBird';
import { wonderStage } from './helpers/wonderStage';

const { livingGarden } = await import('../src/scenes/surface/wonders/livingGarden');
const tempo = { ripple: 11, gaze: 31, descent: 39, greeting: 17, met: looks + 4 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const bones = ['uTrunk', 'uNeck', 'uNearA', 'uNearB', 'uNearC', 'uFarA', 'uFarB', 'uFarC'];
const names = [...bones, 'uTail', 'uFace', 'uGlow', 'uMood', 'uSun'];
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingGarden }, 11, width, height);
const screens = [
  [320, 568],
  [390, 844],
  [768, 600],
  [840, 480],
  [568, 320],
  [844, 390],
  [1280, 720],
  [3840, 1080],
];
/** Where the buttons end, from the middle of the screen. */
const roof = (w: number, h: number) => 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h;
/** The part of the painting in view on a screen, as in light.ts: `at` is its left side, `low` the inset at the top. */
function crop(w: number, h: number, at: number, limit: number) {
  const cover = Math.max(w / 2, h) * 1.12 * 1.02;
  const wide = w / (2 * cover),
    tall = h / cover,
    top = Math.min((1 - tall) / 2, limit);
  return [wide, tall, at * (1 - wide), 1 - tall - top];
}
/** Every joint and every tip on the screen: bones, crest, the edge of its tail, and its crown while it sleeps. */
function points(uniforms: Record<string, number[]>) {
  const [x, y, size] = uniforms.uBody;
  const { uTrunk, uTail, uNeck, uFace, uSun } = uniforms;
  // It sits with folded wings that lie along its flank.
  const all = bones
    .filter((name) => !uFace[3] || !/Near|Far/.test(name))
    .flatMap((name) => {
      const [a, b, c, d] = uniforms[name];
      return [
        [a, b],
        [c, d],
      ];
    });
  const [along, half, bend, long] = uTail;
  for (let u = -1; u <= 1; u += 0.25) {
    const turn = along + uSun[2] * (u * half + bend * long);
    all.push([uTrunk[2] + long * Math.cos(turn), uTrunk[3] + long * Math.sin(turn)]);
  }
  all.push([uNeck[2] + 0.1 * uFace[0], uNeck[3] + 0.25]);
  if (uFace[3]) all.push([-1.1, 0.7], [1.1, 0.7], [0, 1.4]);
  return all.map(([a, b]) => [x + a * size, y + b * size]);
}

test('it flies whole in the picture and clear of the buttons, wherever you are', () => {
  for (const [w, h] of screens)
    for (const at of [0.1, 0.42, 0.9])
      for (const way of [1, -1])
        for (const time of [0, 100]) {
          const { rover, show } = stage(w, h);
          rover.direction = way;
          for (let age = 4; age < leaves + 9; age += 0.31) {
            const { uniforms } = show('descent', age, time, 20, at);
            for (const [x, y] of points(uniforms)) {
              expect(Math.abs(x)).toBeLessThan((0.5 * w) / h);
              expect(y).toBeLessThan(roof(w, h) + 0.003);
            }
            // While it hangs beside you, its body stays above the road.
            if (age > glides + 1 && age < leaves - 1)
              expect(uniforms.uBody[1] - 0.25 * uniforms.uBody[2]).toBeGreaterThan(-0.2);
          }
        }
});

test('it stays whole in the picture while you drive on and the painting moves', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1])
      for (const pace of [-0.05, -0.02, -0.008, 0.008, 0.02, 0.05]) {
        const { rover, show, sight } = stage(w, h);
        rover.direction = way;
        for (let age = 0.1; age < leaves + 9; age += 0.1) {
          const along = Math.max(0, Math.min(1, (pace > 0 ? 0.1 : 0.9) + pace * age));
          sight.view = crop(w, h, along, 0.075);
          // It comes from one painting to the next on the way.
          sight.share = [1 - along, along, 0];
          const { uniforms } = show('descent', age, 100 + age, 20);
          if (!uniforms.uBody[3]) continue;
          for (const [x, y] of points(uniforms)) {
            expect(Math.abs(x)).toBeLessThan((0.5 * w) / h);
            expect(y).toBeLessThan(roof(w, h) + 0.003);
          }
        }
      }
});

test('it stands on a bank that you can see, with its head in the picture', () => {
  for (const [w, h] of screens)
    for (const [region, limit] of [
      [0, 0.018],
      [1, 0.075],
      [2, 0.08],
    ])
      for (let at = 0.05; at < 0.96; at += 0.05)
        for (const way of [1, -1]) {
          const { rover, sight, show } = stage(w, h);
          rover.direction = way;
          sight.view = crop(w, h, at, limit);
          sight.share = [0, 1, 2].map((i) => Number(i === region));
          const { uBody, uNeck, uTrunk } = show('gaze', 17, 100).uniforms;
          const head = [uBody[0] + uNeck[2] * uBody[2], uBody[1] + uNeck[3] * uBody[2]];
          expect(Math.abs(head[0])).toBeLessThan((0.5 * w) / h);
          expect(head[1]).toBeLessThan(roof(w, h));
          // Also with its head low, before it wakes.
          const { uBody: at7, uNeck: low, uFace } = show('gaze', 7, 100).uniforms;
          expect(Math.abs(at7[0] + (low[2] + 0.2 * uFace[0]) * at7[2])).toBeLessThan((0.5 * w) / h);
          // Its feet stay where the bank is when the painting moves.
          const feet = uBody[0] + uTrunk[2] * uBody[2];
          sight.view = [sight.view[0], sight.view[1], sight.view[2] + 0.004, sight.view[3]];
          const next = show('gaze', 17, 100).uniforms;
          const moved = next.uBody[0] + next.uTrunk[2] * next.uBody[2] - feet;
          expect(moved).toBeCloseTo(((-0.004 / sight.view[0]) * w) / h, 5);
        }
});

test('it is a tree until it lifts its head, and lets its leaves fall after it looked', () => {
  const { show } = stage();
  const high = (kind: 'gaze' | 'descent', age: number) => show(kind, age, 100).uniforms;
  expect(high('gaze', 7).uNeck[3]).toBeLessThan(high('gaze', 15).uNeck[3] - 0.2);
  expect(high('gaze', 9).uGlow[1]).toBe(0);
  expect(high('gaze', 15).uGlow[1]).toBe(1);
  expect(high('descent', looks).uGlow[1]).toBeCloseTo(0.6);
  expect(high('gaze', 7).uGlow[3]).toBe(1);
  expect(high('gaze', 15).uGlow[3]).toBe(0);
  expect(high('descent', shares).uMood[3]).toBe(0);
  expect(high('descent', shares).uGlow[1]).toBe(1);
  expect(high('descent', shares + 4).uMood[3]).toBe(1);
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
        const all = [...points(uniforms).flat(), ...uniforms.uGlow, uniforms.uBody[3], uniforms.uMood[0]];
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
    // The painting moves on. Only an animal that sits on it goes along.
    if (kind !== 'gaze') sight.view = [0.8, 0.875, 0.18, 0.06];
    const late = show(kind, tempo[kind] / 2, 0, 19, 0.6);
    expect(early.uniforms.uSun[3]).toBeLessThan(late.uniforms.uSun[3]);
    early.uniforms.uSun[3] = late.uniforms.uSun[3];
    for (const name of [...names, 'uBody']) expect(late.uniforms[name]).toEqual(early.uniforms[name]);
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.05, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      const { uMood, uBody } = uniforms;
      expect(uMood[0] + uMood[2] + uMood[3] + uBody[3]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', shares + 3, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible || gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});

test('on its bank and far away it is whole in the picture and below the buttons', () => {
  for (const [w, h] of [...screens, [768, 1024]])
    for (const [region, limit] of [
      [0, 0.018],
      [1, 0.075],
      [2, 0.08],
    ])
      for (const at of [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95])
        for (const way of [1, -1])
          for (const kind of ['gaze', 'greeting'] as const) {
            const { rover, sight, show } = stage(w, h);
            rover.direction = way;
            sight.view = crop(w, h, at, limit);
            sight.share = [0, 1, 2].map((i) => Number(i === region));
            for (let age = 0.2; age < tempo[kind]; age += 0.4) {
              const { uniforms } = show(kind, age, 100 + age);
              if (!uniforms.uBody[3]) continue;
              const all = points(uniforms);
              expect(Math.max(...all.map(([x]) => Math.abs(x)))).toBeLessThan((0.5 * w) / h);
              expect(Math.max(...all.map(([, y]) => y))).toBeLessThan(roof(w, h));
            }
          }
});

test('it goes with its bank, and stands in the next painting a moment later', () => {
  for (const [w, h] of screens)
    for (const time of [0, 100]) {
      const { show, sight } = stage(w, h);
      const pose = (i: number) => {
        sight.view = crop(w, h, 0.5, 0.04);
        sight.share = [1 - Math.min(1, i / 60), Math.min(1, i / 60), 0];
        return show('gaze', 14 + i / 30, time && time + i / 30).uniforms.uBody;
      };
      sight.view = crop(w, h, 0.5, 0.04);
      show('gaze', 1, time && 87);
      let last = pose(0);
      expect(last[3]).toBe(1);
      let gone = 0;
      for (let i = 1; i <= 120; i++) {
        const now = pose(i);
        if (now[3] < 0.02) gone++;
        // It only changes places where you cannot see it.
        if (now[3] > 0.02 && last[3] > 0.02) expect(Math.abs(now[0] - last[0])).toBeLessThan(0.001);
        last = now;
      }
      expect(gone).toBeLessThan(20);
      expect(last[3]).toBe(1);
    }
});

test('when it leaves, its wings do not push it down behind the hills', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    const low = show('descent', leaves - 2, 98 + leaves).uniforms.uBody;
    for (let age = leaves - 2; age < leaves + 9; age += 0.1) {
      const { uBody } = show('descent', age, 100 + age).uniforms;
      expect(uBody[1]).toBeGreaterThan(Math.min(0.02, low[1] - 0.01));
    }
  }
});

test('in Still it also chooses another bank only while you cannot see it', () => {
  for (const [from, to] of [
    [844, 390],
    [390, 844],
  ].map(([w, h]) => [
    [w, h],
    [h, w],
  ]))
    for (const at of [0.1, 0.3, 0.5, 0.7, 0.9])
      for (const share of [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ]) {
        const { show, sight, resize } = stage(from[0], from[1]);
        sight.share = share;
        sight.view = crop(from[0], from[1], at, 0.04);
        for (let i = 0; i < 90; i++) show('gaze', 10 + i / 30, 0);
        resize(to[0], to[1]);
        sight.view = crop(to[0], to[1], at, 0.04);
        // Where on the painting it stands.
        const bank = (body: number[]) => (body[0] / (to[0] / to[1]) + 0.5) * sight.view[0] + sight.view[2];
        let last = show('gaze', 13, 0).uniforms.uBody;
        for (let i = 1; i < 60; i++) {
          const now = show('gaze', 13 + i / 30, 0).uniforms.uBody;
          if (now[3] > 0.02 && last[3] > 0.02) expect(Math.abs(bank(now) - bank(last))).toBeLessThan(0.001);
          last = now;
        }
        expect(last[3]).toBeGreaterThan(0.9);
      }
});

test('it sets out from the sun', () => {
  const { show, sight } = stage();
  for (const [at, x, y] of [
    [0.1, 0.148, 0.33],
    [0.25, 0.148, 0.33],
  ]) {
    sight.view = crop(1280, 720, at, 0.018);
    show(undefined, 0, 100);
    const { uBody } = show('descent', 2.4, 102).uniforms;
    expect(uBody[0]).toBeCloseTo(((x - sight.view[2]) / sight.view[0] - 0.5) * (1280 / 720), 1);
    // Above the hills, where the sun itself is lower than those.
    expect(uBody[1]).toBeCloseTo(Math.max(0.09, 0.5 - (y - (1 - sight.view[1] - sight.view[3])) / sight.view[1]), 1);
  }
});

test('it never comes or goes behind the hills', () => {
  for (const [w, h] of screens)
    for (const [region, limit] of [
      [0, 0.018],
      [1, 0.075],
      [2, 0.08],
    ])
      for (const at of [0.05, 0.3, 0.55, 0.8, 1]) {
        const { show, sight } = stage(w, h);
        sight.view = crop(w, h, at, limit);
        sight.share = [0, 1, 2].map((i) => Number(i === region));
        for (let age = 2; age < leaves + 9.5; age += 0.25) {
          const { uBody } = show('descent', age, 100 + age).uniforms;
          // Near you it hangs in front of the land. Far away it is small.
          if (uBody[3] > 0 && uBody[2] < 0.08) expect(uBody[1] - 0.3 * uBody[2]).toBeGreaterThan(0.03);
        }
      }
});

test('when you drive on until it is out of sight, it stands on the next bank', () => {
  for (const [w, h] of [
    [390, 844],
    [844, 390],
    [1280, 720],
  ])
    for (const way of [1, -1]) {
      const { rover, show, sight } = stage(w, h);
      rover.direction = way;
      let away = 0;
      for (let i = 0; i < 26 * 30; i++) {
        const age = i / 30;
        sight.view = crop(w, h, 0.5 - way * 0.45 + way * 0.035 * age, 0.018);
        const { uBody, uNeck } = show('gaze', age, 100 + age).uniforms;
        away = uBody[3] > 0.02 && Math.abs(uBody[0] + uNeck[2] * uBody[2]) > (0.5 * w) / h ? away + 1 : 0;
        // Half a second to fade where you cannot see it.
        expect(away).toBeLessThan(18);
      }
    }
});

test('you can see every appearance', () => {
  const { show } = stage();
  expect(show('ripple', 5, 100).uniforms.uMood[2]).toBe(1);
  for (const kind of ['gaze', 'descent', 'greeting'] as const) {
    const { visible, uniforms } = show(kind, tempo[kind] / 2, 100);
    expect(visible).toBe(true);
    expect(uniforms.uBody[3]).toBe(1);
    expect(uniforms.uSun[3]).toBe(1);
  }
});

test('a window that changes a little does not turn it round or move it to another bank', () => {
  for (const [w, h, wide, tall] of [
    [1280, 720, 1281, 720],
    [390, 844, 391, 844],
    [840, 479, 840, 480],
    [841, 480, 840, 480],
  ])
    for (const kind of ['gaze', 'descent', 'greeting'] as const)
      for (const moment of [4, 8, 13, 17, 23])
        for (const at of [0.1, 0.35, 0.6, 0.85])
          for (const share of [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
          ]) {
            const { rover, show, sight, resize } = stage(w, h);
            sight.share = share;
            sight.view = crop(w, h, at, 0.075);
            let last: number[] | undefined,
              seen = 0;
            for (let age = 0.1; age < Math.min(moment + 2, tempo[kind]); age += age > moment - 0.7 ? 1 / 30 : 0.5) {
              if (age > moment) {
                resize(wide, tall);
                rover.direction = -1;
                sight.view = crop(wide, tall, at, 0.075);
              }
              const { uniforms } = show(kind, age, 100 + age);
              const now = [...points(uniforms).flat()];
              // It may only choose another bank while you cannot see it.
              if (last && age > moment - 0.1 && seen > 0.02 && uniforms.uBody[3] > 0.02)
                expect(Math.max(...now.map((value, i) => Math.abs(value - last![i])))).toBeLessThan(0.05);
              last = now;
              seen = uniforms.uBody[3];
            }
          }
});

test('a window that you drag narrower step by step never leaves it outside the picture', () => {
  for (const at of [0.1, 0.25, 0.42, 0.6, 0.8]) {
    const { show, sight, resize } = stage();
    let outside = 0;
    for (let i = 0; i <= 240; i++) {
      const w = 1280 - 4 * i;
      resize(w, 720);
      sight.view = crop(w, 720, at, 0.018);
      const { uniforms } = show('gaze', 12 + i / 30, 100 + i / 30);
      const { uBody: body } = uniforms;
      // Its bank may slide out of the picture, but then it fades within half a second and comes back elsewhere.
      outside = body[3] > 0 && Math.abs(body[0]) >= (0.5 * w) / 720 ? outside + 1 : 0;
      expect(outside).toBeLessThanOrEqual(15);
    }
    // A second later all of it is there.
    for (let i = 1; i < 30; i++) show('gaze', 20 + i / 30, 108 + i / 30);
    const { uniforms } = show('gaze', 21, 109);
    expect(Math.max(...points(uniforms).map(([x]) => Math.abs(x)))).toBeLessThan((0.55 * 320) / 720);
    expect(uniforms.uBody[3]).toBeGreaterThan(0.9);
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

test('a window that changes at once does not turn it round or throw it across the picture', () => {
  for (const kind of ['gaze', 'descent', 'greeting'] as const)
    for (const [w, h] of [
      [1120, 720],
      [1000, 720],
      [1280, 600],
    ]) {
      const { rover, show, sight, resize } = stage(1280, 720);
      sight.view = crop(1280, 720, 0.4, 0.018);
      for (let age = 0.1; age < 13; age += 0.1) show(kind, age, 100 + age);
      const before = show(kind, 13, 113).uniforms;
      rover.direction = -1;
      resize(w, h);
      sight.view = crop(w, h, 0.4, 0.018);
      const after = show(kind, 13.03, 113.03).uniforms;
      expect(after.uSun[2]).toBe(before.uSun[2]);
      expect(Math.abs(after.uBody[0] / (w / h) - before.uBody[0] / (1280 / 720))).toBeLessThan(0.12);
      // What does not fit any more fades, and comes back whole.
      for (let i = 1; i < 60; i++) show(kind, 13 + i / 30, 113 + i / 30);
      const { uniforms } = show(kind, 15, 115);
      if (kind === 'gaze') expect(uniforms.uBody[3]).toBeGreaterThan(0.9);
      expect(Math.max(...points(uniforms).map(([x]) => Math.abs(x)))).toBeLessThan((0.5 * w) / h + 0.025);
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
        const far = (u: typeof now) => Math.max(...points(u).map(([x]) => Math.abs(x)));
        expect(now.uBody[3]).toBeGreaterThan(other.uBody[3] - 0.1);
        expect(far(now)).toBeLessThan(Math.max((0.5 * w1) / h1 + 0.025, far(other) + 0.01));
      }
});
