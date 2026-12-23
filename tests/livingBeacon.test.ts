import { expect, test } from 'bun:test';
import { finds, greets, scatters } from '../src/config/wonders/sandShip';
import { wonderStage } from './helpers/wonderStage';

const { topInset } = await import('../src/scenes/surface/light');
const { livingBeacon } = await import('../src/scenes/surface/wonders/livingBeacon');
const tempo = { ripple: 11, gaze: 28, descent: 40, greeting: 17, met: greets };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingBeacon }, 6, width, height);
const screens = [
  [320, 568],
  [390, 844],
  [844, 390],
  [1280, 720],
  [3840, 1080],
];

test('its lamp hangs in the picture and shines on you when it greets, wherever you are', () => {
  for (const [w, h] of screens)
    for (const at of [0.2, 0.42, 0.7])
      for (const time of [0, 100]) {
        const { rover, show } = stage(w, h);
        const { uniforms } = show('descent', finds + 4, time, 20, at);
        const [x, y, tx, ty] = uniforms.uBeam;
        expect(Math.abs(x)).toBeLessThan((0.5 * w) / h);
        expect(tx).toBeCloseTo(((at - 0.5) * w) / h, 5);
        // The stage puts the ground line at 0.7 of the height.
        expect(ty).toBeCloseTo(rover.surface(rover.x) / h - 0.2 + 0.03, 5);
        expect(y).toBeGreaterThan(ty + 0.1);
        expect(uniforms.uLamp[0]).toBeGreaterThan(0.8);
      }
});

test('it blinks short, short, long', () => {
  const { show } = stage();
  const dark: number[] = [];
  let was = false;
  for (let age = greets - 0.2; age < scatters - 1; age += 0.02) {
    const off = show('descent', age, 100).uniforms.uLamp[0] < 0.75;
    if (off && !was) dark.push(0);
    if (off) dark[dark.length - 1] += 0.02;
    was = off;
  }
  expect(dark.length).toBe(3);
  expect(dark[2]).toBeGreaterThan(1.5 * dark[0]);
  expect(dark[1]).toBeCloseTo(dark[0], 1);
});

test('it comes from outside the picture and the wind takes all of it', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    const { uniforms } = show('descent', 4.6, 100);
    expect(uniforms.uShip[0] - uniforms.uShip[2]).toBeGreaterThan((0.5 * w) / h);
    expect(show('descent', greets, 100).uniforms.uShip[3]).toBeGreaterThan(0.85);
    expect(show('descent', tempo.descent - 2, 100).uniforms.uPose[2]).toBe(0);
  }
});

test('later it passes whole and small in the open sky', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (let age = 3; age < 14; age++) {
      const [x, y, size] = show('greeting', age, 100).uniforms.uShip;
      expect(Math.abs(x) + size * 0.5).toBeLessThan((0.5 * w) / h);
      expect(y).toBeGreaterThan(0.2);
      expect(y + 0.2 * size).toBeLessThan(0.42);
      const { uShip, uPose, uShow } = show('greeting', Math.max(4, Math.min(12, age)), 100).uniforms;
      expect(uShip[3]).toBeGreaterThan(0.9);
      expect(uPose[2] * Number(uShow)).toBeGreaterThan(0.8);
    }
  }
});

/** The part of the painting that the game shows on a screen while you drive; `start` is how far to the right. */
const crop = (w: number, h: number, start: number, region: number, blend = -0.26) => {
  const cover = Math.max(w / 2, h) * 1.12 * 1.02;
  const wide = w / (cover * 2),
    tall = h / cover;
  return [wide, tall, (1 - wide) * start, 1 - tall - topInset('beacon', region, blend, tall)];
};
const only = (region: number) => [0, 1, 2].map((i) => Number(i === region));

test('the first signal is in the picture on every screen, in every region', () => {
  for (const [w, h] of screens)
    for (const region of [0, 1, 2])
      for (const time of [0, 100])
        for (const start of [0, 0.5, 1]) {
          const { show, sight } = stage(w, h);
          sight.share = only(region);
          sight.view = crop(w, h, start, region);
          show(undefined, 0, time);
          const { uniforms, aura } = show('ripple', 4.2, time);
          expect(Math.abs(uniforms.uBeam[0])).toBeLessThan((0.471 * w) / h);
          expect(Math.abs(uniforms.uBeam[1])).toBeLessThan(0.461);
          expect(uniforms.uLamp[1]).toBeGreaterThan(0.5);
          expect(aura.power).toBeGreaterThan(0.05);
        }
});

test('its lamp hangs exactly where it is painted when the screen shows that place', () => {
  for (const [w, h] of [
    [844, 390],
    [1280, 720],
  ])
    for (const [region, x, y] of [
      [0, 0.67, 0.35],
      [1, 0.54, 0.46],
      [2, 0.52, 0.2],
    ]) {
      const { show, sight } = stage(w, h);
      sight.share = only(region);
      const [wide, tall, left, low] = (sight.view = crop(w, h, 0.5, region));
      const [bx, by] = show('ripple', 4.2, 100).uniforms.uBeam;
      expect(bx).toBeCloseTo((((x - left) / wide - 0.5) * w) / h, 5);
      expect(by).toBeCloseTo(0.5 - (y - (1 - tall - low)) / tall, 5);
    }
});

test('a lamp that you can see stays where it is painted, up to the edge of the picture', () => {
  for (const [w, h] of [
    [1024, 768],
    [1280, 480],
    [1280, 720],
    [390, 844],
  ])
    for (const time of [0, 100])
      for (const [region, x, y] of [
        [0, 0.67, 0.35],
        [1, 0.54, 0.46],
        [2, 0.52, 0.2],
      ]) {
        const { show, sight } = stage(w, h);
        sight.share = only(region);
        let checked = 0;
        // It comes in at one side while you drive, and goes out at the other. It starts in the middle.
        for (const way of [1, -1])
          for (let u = 0; u < 0.47; u += 0.01) {
            const [wide, tall, , low] = crop(w, h, 0.5, region);
            const left = x - (0.5 + way * u) * wide;
            if (left < 0 || left > 1 - wide) continue;
            sight.view = [wide, tall, left, low];
            const { uniforms, aura } = show('gaze', 12 + u, time);
            expect(uniforms.uBeam[0]).toBeCloseTo((way * u * w) / h, 5);
            expect(uniforms.uBeam[1]).toBeCloseTo(0.5 - (y - (1 - tall - low)) / tall, 5);
            expect(aura.x).toBeCloseTo(0.5 + way * u, 5);
            checked++;
          }
        expect(checked).toBeGreaterThan(5);
      }
});

test('a lamp just inside the picture is not moved, one just outside starts well inside and keeps that place', () => {
  const [w, h] = [390, 844],
    aspect = w / h;
  for (const time of [0, 100])
    for (const side of [1, -1]) {
      const at = (off: number, kind: 'gaze' | undefined, age: number, held: ReturnType<typeof stage>) => {
        const [wide, tall, , low] = crop(w, h, 0.5, 1);
        held.sight.share = only(1);
        held.sight.view = [wide, tall, 0.54 - (0.5 + side * off) * wide, low];
        return (side * held.show(kind, age, time).uniforms.uBeam[0]) / aspect;
      };
      const inside = stage(w, h);
      at(0.46, undefined, 0, inside);
      expect(at(0.46, 'gaze', 12, inside)).toBeCloseTo(0.46, 5);
      const outside = stage(w, h);
      at(0.6, undefined, 0, outside);
      expect(at(0.6, 'gaze', 12, outside)).toBeCloseTo(0.36, 5);
      // The picture pans, and it pans along.
      expect(at(0.5, 'gaze', 12.1, outside)).toBeCloseTo(0.26, 5);
    }
});

test('its searchlight stays in the picture, without a jump, while you drive into the next painting', () => {
  for (const [w, h] of screens)
    for (const time of [0, 100])
      for (const from of [0, 1, 2])
        for (const to of [(from + 1) % 3, (from + 2) % 3]) {
          const { show, sight } = stage(w, h);
          const edge = (0.5 * w) / h;
          let last: number[] | undefined;
          for (let i = 0; i <= 200; i++) {
            const u = i / 200;
            sight.share = [0, 1, 2].map((k) => (k === from ? 1 - u : k === to ? u : 0));
            // The picture also pans, from one side of the painting to the other.
            const a = crop(w, h, 0.2, from),
              b = crop(w, h, 0.8, to);
            sight.view = a.map((v, k) => v + (b[k] - v) * u);
            const { uniforms, aura } = show('gaze', 4 + u * 16, time);
            const [x, y, tx, ty] = uniforms.uBeam;
            expect(Math.abs(x)).toBeLessThan(0.941 * edge);
            expect(Math.abs(y)).toBeLessThan(0.461);
            if (last) {
              expect(Math.abs(x - last[0])).toBeLessThan(0.02 * Math.max(1, 2 * edge));
              expect(Math.abs(y - last[1])).toBeLessThan(0.02);
              expect(Math.abs(tx - last[2])).toBeLessThan(0.05 * Math.max(1, 2 * edge));
              // The beam comes down from 1.75 at most in three seconds: 0.07 in one step.
              expect(Math.abs(ty - last[3])).toBeLessThan(0.07);
              expect(Math.abs(aura.x - last[4])).toBeLessThan(0.03);
            }
            last = [x, y, tx, ty, aura.x];
          }
        }
});

test('its lamp stays in the painting that is in view, and its light where the beam ends', () => {
  const { show, sight, rover } = stage();
  const before = show('gaze', 10, 0);
  sight.view = [0.8, 0.875, 0.15, 0.06];
  const moved = show('gaze', 11, 0).uniforms.uBeam;
  expect(moved[0]).toBeCloseTo(before.uniforms.uBeam[0] - (0.05 / 0.8) * (1280 / 720), 5);
  sight.share = only(1);
  const next = show('gaze', 12, 0).uniforms.uBeam;
  expect(next[0]).toBeCloseTo(((0.54 - 0.15) / 0.8 - 0.5) * (1280 / 720), 5);
  rover.x += 700;
  // The wide camera changes the zoom, not the screen.
  sight.zoom = 0.75;
  const later = show('gaze', 13, 0, 19, 0.7);
  expect(later.uniforms.uBeam.slice(2)).toEqual(before.uniforms.uBeam.slice(2));
  expect(later.spot).toEqual(before.spot);
});

test('a turned screen in Still gets its own road, and an interrupted ship dissolves', () => {
  const { show, resize, rover } = stage(390, 844);
  show('descent', 10, 0);
  resize(844, 390);
  expect(show('descent', 12, 0).uniforms.uBeam[3]).toBeCloseTo(rover.surface(rover.x) / 390 - 0.2 + 0.03, 5);
  const whole = show('descent', finds + 4, 100).aura.power;
  expect(show('descent', finds + 4, 100, 19, 0.42, 0.5).aura.power).toBeCloseTo(whole / 2, 5);
  const gone = show('descent', finds + 4, 100, 19, 0.42, 0);
  expect(gone.visible || gone.glows).toBe(false);
});

test('the wind takes the hull before the lights', () => {
  const { show } = stage();
  const { uShip, uLamp, uPose } = show('descent', 32.5, 100).uniforms;
  expect(uShip[3]).toBeLessThan(0.5);
  expect(uLamp[1]).toBeGreaterThan(0.8);
  expect(uPose[1]).toBeGreaterThan(1);
});

test('nothing jumps, and every number stays finite', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[] | undefined,
        place: number[] = [],
        from = NaN;
      for (let i = 0; i < tempo[kind] * 30; i++) {
        const { uniforms, aura } = show(kind, i / 30, 100 + i / 30);
        // Song and animals follow its light.
        if (aura.power > 0.03 && from >= 0) expect(Math.abs(aura.x - from)).toBeLessThan(0.05);
        from = aura.power > 0.03 ? aura.x : NaN;
        for (const value of Object.values(uniforms)) expect([value].flat().every(Number.isFinite)).toBe(true);
        const all = [uniforms.uPose, uniforms.uLamp, uniforms.uMood[0], uniforms.uMood[1]].flat();
        const now = [...uniforms.uShip, ...uniforms.uBeam];
        if (last) for (let k = 0; k < all.length; k++) expect(Math.abs(all[k] - last[k])).toBeLessThan(0.16);
        // What cannot be seen may change places.
        if (last && uniforms.uPose[2] + uniforms.uLamp[0] + uniforms.uLamp[1] > 0.02)
          for (let k = 0; k < now.length; k++) expect(Math.abs(now[k] - place[k])).toBeLessThan(0.12);
        last = i ? all : undefined;
        place = now;
      }
    }
  }
});

test('Still holds one picture of each appearance and only fades it', () => {
  for (const kind of kinds) {
    const { show, rover } = stage();
    const early = show(kind, 1, 0).uniforms;
    rover.x += 1960;
    const late = show(kind, tempo[kind] / 2, 0, 19, 0.6).uniforms;
    expect(Number(early.uShow)).toBeLessThan(Number(late.uShow));
    for (const name of ['uMood', 'uShip', 'uPose', 'uBeam', 'uLamp']) expect(late[name]).toEqual(early[name]);
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.05, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      const { uMood, uPose, uLamp } = uniforms;
      expect(uMood[0] + uMood[1] + uPose[2] + uLamp[0] + uLamp[1]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', finds + 4, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible).toBe(false);
  expect(gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});
