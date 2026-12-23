import { expect, test } from 'bun:test';
import { goes, hangs, looks, rises } from '../src/config/wonders/nightMoth';
import { wonderStage } from './helpers/wonderStage';

const { livingWindows } = await import('../src/scenes/surface/wonders/livingWindows');
const tempo = { ripple: 11, gaze: 28, descent: 38, greeting: 16, met: looks + 4 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const names = ['uMood', 'uHome', 'uMoth', 'uPose', 'uWing', 'uFlap', 'uSwarm'];
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingWindows }, 8, width, height);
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

test('it hangs whole in the picture and clear of the buttons, wherever you are', () => {
  for (const [w, h] of screens)
    for (const at of [0.1, 0.42, 0.9])
      for (const way of [1, -1])
        for (const time of [0, 100]) {
          const { rover, show } = stage(w, h);
          rover.direction = way;
          for (let age = 4; age < goes + 9; age += 0.23) {
            const { uMoth, uWing, uFlap, uPose, uShow } = show('descent', age, time, 20, at).uniforms;
            const [x, y, size, here] = uMoth;
            if (age < goes) expect(here).toBe(1);
            // The tips of its front wings and of its antennae, turned, leaning and nearer or further as in the shader.
            for (const side of [-1, 1])
              for (const [px, py] of [
                [side * (0.035 + 0.98 * uPose[side < 0 ? 2 : 3]), 0.52 + uFlap[0]],
                [side * 0.23, 0.57],
              ]) {
                const near = 1 / (1 - uShow[2] * px),
                  u = px * near * size,
                  v = py * near * size;
                expect(Math.abs(x + u * uPose[1] + v * uPose[0])).toBeLessThan((0.5 * w) / h);
                expect(y + v * uPose[1] - u * uPose[0]).toBeLessThan(roof(w, h) + 0.003);
              }
            if (age < hangs + 1 || age > goes) continue;
            // Its eyes look at you above the road.
            expect(y - 0.45 * size).toBeGreaterThan(-0.1);
            // Its tails hang no lower than the road.
            expect(y - size).toBeGreaterThan(-0.22);
            if (age > looks + 2.5) expect(uWing[2]).toBe(1);
          }
        }
});

/** Every point of its outline on the screen, as the shader draws it. */
function outline({ uMoth, uPose, uWing, uFlap, uShow }: Record<string, number[]>) {
  const arc = (x: number) => Math.sqrt(Math.max(0, 1 - x * x)),
    points: number[][] = [];
  for (const side of [-1, 1]) {
    const put = (x: number, y: number) => {
      const near = uMoth[2] / (1 - uShow[2] * x);
      points.push([uMoth[0] + near * (x * uPose[1] + y * uPose[0]), uMoth[1] + near * (y * uPose[1] - x * uPose[0])]);
    };
    const add = (r: number, angle: number, down: number) => {
      // Closed, its wings hang down.
      const a = angle - (down ? 0.42 : 1.2) * (1 - uWing[0]),
        wx = r * Math.cos(a);
      if (wx < 0) return;
      const y = r * Math.sin(a) - down + 0.1 + uFlap[0] * wx * (0.6 + 0.4 * wx);
      put(side * (0.035 + wx * Math.max(0.06, uPose[side < 0 ? 2 : 3])), y);
    };
    // Its antennae.
    put(side * 0.23, 0.57);
    for (let a = -0.49; a < 0.67; a += 0.04) {
      const u = Math.max(0, Math.min(1, (a + 0.34) / 0.8));
      const r = 0.66 + 0.4 * u * u * (1.5 - 0.5 * u);
      add(r * arc(Math.max(0, a - 0.4) / 0.27) * arc(Math.max(0, -0.3 - a) / 0.2), a, 0);
    }
    for (let a = -1.5; a < 0.2; a += 0.1)
      add(
        (0.72 + 0.018 * Math.cos(a * 22)) * arc(Math.max(0, a + 0.35) / 0.62) * arc(Math.max(0, -1 - a) / 0.62),
        a,
        0.05
      );
    for (const r of [0.8, 0.9, 0.98])
      for (const wide of [-0.08, 0.08])
        add(r, -1.12 + (uFlap[1] + side * uFlap[3]) * r * r - 0.14 * r + wide / r, 0.05);
  }
  return points;
}

test('it stays whole in the picture while you drive on and the painting moves', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1])
      for (const pace of [-0.05, -0.03, -0.02, -0.008, 0.008, 0.02, 0.03, 0.05]) {
        const { rover, show, sight } = stage(w, h);
        rover.direction = way;
        for (const from of [0.1, 0.3, 0.5, 0.7])
          for (let age = 0.1; age < goes + 8; age += 0.2) {
            const at = pace > 0 ? from : 1 - from;
            sight.view = crop(w, h, Math.max(0, Math.min(1, at + pace * age)), 1);
            const { uniforms } = show('descent', age, 100 + age, 20);
            // Whole from the moment that you see it until it is gone.
            if (!uniforms.uMoth[3]) continue;
            const points = outline(uniforms);
            expect(Math.max(...points.map(([x]) => Math.abs(x)))).toBeLessThan((0.5 * w) / h + 0.001);
            expect(Math.max(...points.map(([, y]) => y))).toBeLessThan(roof(w, h) + 0.01);
          }
      }
});

test('a window that changes while it flies does not throw it to another place', () => {
  for (const moment of [4, 8, looks, goes + 2, goes + 5]) {
    const { show, sight, resize } = stage(390, 844);
    let last = 0;
    for (let age = 0.1; age < goes + 8; age += 1 / 30) {
      const at = Math.min(1, 0.1 + 0.02 * age);
      if (age > moment) resize(391, 844);
      sight.view = crop(age > moment ? 391 : 390, 844, at, 1);
      const [x, , , here] = show('descent', age, 100 + age, 20).uniforms.uMoth;
      if (here && age > 2.2) expect(Math.abs(x - last)).toBeLessThan(0.02);
      last = x;
    }
  }
});

test('on its wall it stays below the buttons, also when the painting moves up behind them', () => {
  for (const [w, h] of screens)
    for (const at of [0.15, 0.5, 0.85])
      for (const region of [0, 1, 2]) {
        const { show, sight } = stage(w, h);
        sight.share = [0, 1, 2].map((i) => Number(i === region));
        for (let age = 0.1; age < 28; age += 0.2) {
          sight.view = crop(w, h, at, 0.4 * (age / 28));
          const { uniforms } = show('gaze', age, 100 + age);
          if (!uniforms.uMoth[3]) continue;
          expect(Math.max(...outline(uniforms).map(([, y]) => y))).toBeLessThan(roof(w, h) + 0.001);
        }
      }
});

test('a window that changes a little leaves it on its wall, and it glides away from a new row of buttons', () => {
  for (const [w, h, wide, tall] of [
    [390, 844, 391, 844],
    [840, 479, 840, 480],
    [840, 480, 841, 480],
  ])
    for (const [kind, end] of [
      ['gaze', 27],
      ['descent', goes],
      ['greeting', 15],
    ] as const)
      for (const moment of [8, 11, 13])
        for (const from of [0.1, 0.35, 0.6]) {
          const { show, sight, resize } = stage(w, h);
          let last: number[] | undefined,
            seen = 0;
          for (let age = 0.1; age < end; age += 1 / 30) {
            const late = age > moment;
            if (late) resize(wide, tall);
            sight.view = crop(late ? wide : w, late ? tall : h, from + 0.012 * age, 0.2);
            const { uniforms } = show(kind, age, 100 + age);
            const { uMoth, uHome } = uniforms;
            const now = kind === 'gaze' ? [uMoth[0], uMoth[1], uHome[0]] : [uMoth[0], uMoth[1]];
            // It may only choose another wall while you cannot see it.
            if (last && age > 2.2 && seen > 0.02 && uMoth[3] > 0.02)
              for (const [i, value] of now.entries()) expect(Math.abs(value - last[i])).toBeLessThan(0.03);
            last = now;
            seen = uMoth[3];
            if (age > moment + 1)
              expect(Math.max(...outline(uniforms).map(([, y]) => y))).toBeLessThan(roof(wide, tall) + 0.01);
          }
        }
});

test('it always sits on a lit wall that you can see, and on the great window when that is in sight', () => {
  for (const [w, h] of screens)
    for (const [region, limit, great] of [
      [0, 1, 0.4925],
      [1, 1, 0.53],
      [2, 0.08, 0.5],
    ])
      for (let at = 0.12; at < 0.9; at += 0.04)
        for (const way of [1, -1]) {
          const { rover, sight, show } = stage(w, h);
          rover.direction = way;
          sight.view = crop(w, h, at, limit);
          sight.share = [0, 1, 2].map((i) => Number(i === region));
          const { uMoth, uHome } = show('gaze', 16, 100).uniforms;
          const [x, y, size] = uMoth;
          // Both eyes on its wings are in the picture.
          expect(Math.abs(x) + 0.5 * size).toBeLessThan((0.5 * w) / h);
          expect(y + 0.3 * size).toBeLessThan(roof(w, h));
          expect(y).toBeGreaterThan(-0.15);
          const window = ((great - sight.view[2]) / sight.view[0] - 0.5) * (w / h);
          const seen = Math.abs(window) + 1.3 * size < (0.5 * w) / h;
          if (seen && w / h < 3) expect(uHome[0]).toBeCloseTo(window, 5);
        }
});

test('a window that changes a little does not move it, and it does not follow you once it has set out', () => {
  const { show, resize } = stage();
  show('descent', 1, 100, 19, 0.4);
  const before = show('descent', looks, 100, 19, 0.4);
  resize(1281, 720);
  const after = show('descent', looks, 100, 19, 0.58);
  for (const i of [0, 1, 2]) expect(after.uniforms.uMoth[i]).toBeCloseTo(before.uniforms.uMoth[i], 2);
  expect(after.aura.x).toBeCloseTo(before.aura.x, 2);
});

test('it stays on its wall while the painting moves behind the road', () => {
  const { show, sight } = stage();
  const first = show('gaze', 8, 100).uniforms.uMoth[0];
  for (let i = 1; i <= 20; i++) {
    sight.view = [0.8, 0.875, 0.1 + 0.005 * i, 0.06];
    const { uMoth } = show('gaze', 8, 100).uniforms;
    expect(uMoth[0]).toBeCloseTo(first - ((0.005 * i) / 0.8) * (1280 / 720), 5);
  }
});

test('it goes when its wall goes, where one painting gives way to the next', () => {
  const { show, sight } = stage();
  expect(show('gaze', 12, 100).uniforms.uMoth[3]).toBe(1);
  let last = 1;
  for (let i = 0; i <= 20; i++) {
    const gone = i / 20;
    sight.share = [1 - gone, gone, 0];
    const { uMoth, uHome } = show('gaze', 12 + gone, 100 + gone).uniforms;
    expect(uMoth[3]).toBeLessThanOrEqual(last);
    expect(uHome[3]).toBeLessThanOrEqual(uMoth[3]);
    last = uMoth[3];
  }
  expect(last).toBeLessThan(0.01);
});

test('it opens its wings before its eyes light up, and closes them after', () => {
  const { show } = stage();
  let open = false;
  for (let age = 5; age < 24; age += 0.1) {
    const { uWing } = show('gaze', age, 100).uniforms;
    if (uWing[2] > 0.1) expect(uWing[0]).toBeGreaterThan(0.6);
    open ||= uWing[0] > 0.9 && uWing[2] === 1;
    if (age < 9) expect(uWing[0]).toBe(0);
  }
  expect(open).toBe(true);
});

test('the small ones come out after it looked at you, and leave with it', () => {
  const { show } = stage();
  expect(show('descent', rises - 0.1, 100).uniforms.uSwarm[0]).toBe(0);
  const { uSwarm, uMoth } = show('descent', goes, 100).uniforms;
  expect(uSwarm[0]).toBe(1);
  expect(Math.abs(uSwarm[2] - uMoth[0])).toBeLessThan(0.1);
  expect(show('descent', 37.6, 100).uniforms.uSwarm[0]).toBe(0);
});

test('far away it crosses the sky with its head first, below the buttons', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1]) {
      const { rover, show } = stage(w, h);
      rover.direction = way;
      let last = -Infinity;
      for (let age = 1; age < 15; age += 0.1) {
        const { uMoth, uPose } = show('greeting', age, 100).uniforms;
        expect(way * uMoth[0]).toBeGreaterThan(last);
        last = way * uMoth[0];
        expect(way * uPose[0]).toBeGreaterThan(0.5);
        expect(uMoth[1] + 0.9 * uMoth[2]).toBeLessThan(roof(w, h) + 0.01);
        expect(Math.abs(uMoth[0]) + uMoth[2]).toBeLessThan((0.55 * w) / h);
      }
    }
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
        const all = [uniforms.uMoth, uniforms.uPose, uniforms.uWing, uniforms.uFlap, uniforms.uMood[0]].flat();
        if (last) for (let k = 0; k < all.length; k++) expect(Math.abs(all[k] - last[k])).toBeLessThan(0.12);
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
    // The painting moves on. Only what sits on it goes along.
    if (kind === 'descent') sight.view = [0.8, 0.875, 0.18, 0.06];
    const late = show(kind, tempo[kind] / 2, 0, 19, 0.6);
    expect(early.uniforms.uShow[0]).toBeLessThan(late.uniforms.uShow[0]);
    for (const name of names)
      if (kind !== 'descent' || name !== 'uHome') expect(late.uniforms[name]).toEqual(early.uniforms[name]);
    expect(late.uniforms.uShow.slice(2)).toEqual(early.uniforms.uShow.slice(2));
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.05, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      const { uMood, uMoth, uHome, uSwarm } = uniforms;
      expect(uMood[0] + uMood[2] + Math.abs(uMood[3]) + uMoth[3] + uHome[3] + uSwarm[0]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', looks + 2, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible || gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});

test('one of its two layers draws it, never both and never none', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (let age = 0.5; age < tempo[kind] - 0.3; age += 0.05) {
      const { layers } = show(kind, age, 100),
        far = layers[1];
      // 0 draws all of it, 1 all but the moth, 2 only the moth.
      const drawn = layers.filter((layer) => layer.visible && layer.uniforms.uShow[1] !== 1);
      if (far.uniforms.uMoth[3] > 0) expect(drawn.length).toBe(1);
      expect(far.visible).toBe(true);
    }
  show('descent', looks, 100);
  expect(show(undefined, 0, 101).layers.map((layer) => layer.visible)).toEqual([false, false]);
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
      const { uMoth: body } = uniforms;
      // Its wall may slide out of the picture, but then it fades within half a second and comes back elsewhere.
      outside = body[3] > 0 && Math.abs(body[0]) >= (0.5 * w) / 720 ? outside + 1 : 0;
      expect(outside).toBeLessThanOrEqual(15);
    }
    // A second later all of it is there.
    for (let i = 1; i < 30; i++) show('gaze', 20 + i / 30, 108 + i / 30);
    const { uniforms } = show('gaze', 21, 109);
    expect(Math.max(...outline(uniforms).map(([x]) => Math.abs(x)))).toBeLessThan((0.55 * 320) / 720);
    expect(uniforms.uMoth[3]).toBeGreaterThan(0.9);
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
      const y = show(kind, 5 + i / 30, 100 + i / 30).uniforms.uMoth[1];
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
          const now = show(kind, 5 + i / 30, 100 + i / 30).uniforms.uMoth;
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
        expect(show('gaze', 12 + i / 30, 100 + i / 30).uniforms.uMoth[3]).toBeGreaterThan(0.9);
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
        expect(now.uMoth[3]).toBeGreaterThan(other.uMoth[3] - 0.1);
        expect(far(now)).toBeLessThan(Math.max((0.5 * w1) / h1 + 0.025, far(other) + 0.01));
      }
});
