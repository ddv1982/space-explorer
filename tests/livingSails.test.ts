import { expect, test } from 'bun:test';
import { glides, leaves, looks, shares } from '../src/config/wonders/sailDragon';
import { wonderStage } from './helpers/wonderStage';

const { livingSails } = await import('../src/scenes/surface/wonders/livingSails');
const tempo = { ripple: 11, gaze: 29, descent: 39, greeting: 17, met: looks + 4 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const bones = ['uTrunk', 'uNeck', 'uTail', 'uNearA', 'uNearB', 'uNearC', 'uFarA', 'uFarB', 'uFarC'];
const names = [...bones, 'uFace', 'uGlow', 'uMood', 'uSun'];
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingSails }, 9, width, height);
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
/** Every joint and every tip on the screen. */
function points(uniforms: Record<string, number[]>) {
  const [x, y, size] = uniforms.uBody;
  return bones.flatMap((name) => {
    const [a, b, c, d] = uniforms[name];
    return [
      [x + a * size, y + b * size],
      [x + c * size, y + d * size],
    ];
  });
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

test('it sits on a wall that you can see, with its head in the picture', () => {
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
          // Its feet stay where the wall is when the painting moves.
          const feet = uBody[0] + uTrunk[2] * uBody[2];
          sight.view = [sight.view[0], sight.view[1], sight.view[2] + 0.004, sight.view[3]];
          const next = show('gaze', 17, 100).uniforms;
          const moved = next.uBody[0] + next.uTrunk[2] * next.uBody[2] - feet;
          expect(moved).toBeCloseTo(((-0.004 / sight.view[0]) * w) / h, 5);
        }
});

test('it lifts its head before it looks, and gives you its light after that', () => {
  const { show } = stage();
  const high = (kind: 'gaze' | 'descent', age: number) => show(kind, age, 100).uniforms;
  expect(high('gaze', 7).uNeck[3]).toBeLessThan(high('gaze', 15).uNeck[3] - 0.2);
  expect(high('gaze', 9).uGlow[1]).toBe(0);
  expect(high('gaze', 15).uGlow[1]).toBe(1);
  expect(high('descent', looks).uGlow[1]).toBe(0);
  expect(high('descent', shares).uMood[3]).toBe(0);
  expect(high('descent', shares).uGlow[1]).toBe(1);
  expect(high('descent', shares + 4).uMood[3]).toBe(1);
});

test('its bones keep their length when the wings beat', () => {
  const { show } = stage();
  // Seen from one side and in perspective a bone looks shorter or a little longer, never stretched.
  for (let age = 3; age < 37; age += 0.1) {
    const { uNearA, uNearB, uNearC, uFarA, uFarB } = show('descent', age, 100).uniforms;
    for (const [arm, hand] of [
      [uNearA, uNearB],
      [uFarA, uFarB],
    ]) {
      expect(Math.hypot(arm[2] - arm[0], arm[3] - arm[1])).toBeLessThan(0.36 * 1.6);
      expect(Math.hypot(hand[0] - arm[2], hand[1] - arm[3])).toBeLessThan(0.98 * 1.6);
    }
    expect(Math.hypot(uNearC[2] - uNearA[2], uNearC[3] - uNearA[3])).toBeLessThan(0.62 * 1.6);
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

test('a window that changes does not turn it round or move it to another wall', () => {
  for (const kind of ['gaze', 'descent'] as const) {
    const { rover, show, resize } = stage();
    show(kind, 1, 100);
    const before = show(kind, 17, 100).uniforms;
    rover.direction = -1;
    resize(1281, 720);
    const after = show(kind, 17, 100).uniforms;
    for (const name of [...bones, 'uBody'])
      for (let i = 0; i < 4; i++) expect(after[name][i]).toBeCloseTo(before[name][i], 2);
  }
});
