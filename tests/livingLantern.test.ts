import { expect, test } from 'bun:test';
import { dives, held, turns } from '../src/config/wonders/lanternMedusa';
import { wonderStage } from './helpers/wonderStage';

const { livingLantern } = await import('../src/scenes/surface/wonders/livingLantern');
const tempo = { ripple: 11, gaze: 28, descent: 38, greeting: 16, met: held };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingLantern }, 5, width, height);
const screens = [
  [240, 1500],
  [320, 1080],
  [320, 568],
  [390, 844],
  [844, 390],
  [1280, 720],
  [3840, 1080],
];

test('she swims in the picture, under the ship, when she has seen you, wherever you are', () => {
  for (const [w, h] of screens)
    for (const at of [0.1, 0.2, 0.42, 0.46, 0.7, 0.9]) {
      for (const way of [1, -1]) {
        const { rover, show } = stage(w, h);
        rover.direction = way;
        // From the first long look until she dives.
        for (let i = 0; i <= 80; i++) {
          const age = held - 2 + ((dives - held + 2) * i) / 80;
          const [x, , size] = show('descent', age, 100, 20, at).uniforms.uBell;
          // The waves bend her outline by at most 0.0295: half of 0.045 and half of 0.014 in the shader.
          expect(way * x + size * 1.15 + 0.0295).toBeLessThan((0.5 * w) / h);
          // Behind her middle the bell ends at its rim: 0.28 of lip and 0.21 because she leans.
          expect(way * x - 0.5 * size - 0.0295).toBeGreaterThan((-0.5 * w) / h);
        }
      }
      const { uniforms } = stage(w, h).show('descent', held, 100, 20, at);
      const [x, y, size] = uniforms.uBell;
      expect(Math.abs(x) + size).toBeLessThan((0.5 * w) / h);
      // The sea under the ship is about this deep on the screen.
      expect(y - size).toBeGreaterThan(uniforms.uMood[3] - 0.285);
      expect(uniforms.uHeart[0]).toBeGreaterThan(0);
      expect(uniforms.uAwake[0]).toBeGreaterThan(1);
    }
});

test('she never leaves the sea', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds)
      for (const time of [0, 100])
        for (let age = 0; age < tempo[kind]; age += 0.1) {
          const { uBell, uMood, uAwake } = show(kind, age, time).uniforms;
          if (!uAwake?.[0]) continue;
          const [, y, size] = uBell;
          // Half her height on her side; the far waves behind her start 0.055 above the ship's own water.
          const tall = size * Math.hypot(uAwake[1], 1.15 * uAwake[2]);
          expect(y + tall).toBeLessThan(uMood[3] + 0.03);
          // She swims the way her bell points: with you, and mostly level.
          expect(uAwake[1]).toBeGreaterThan(0.95);
        }
  }
});

test('she comes from behind, dives ahead of you and is gone before the meeting ends, whichever way you fly', () => {
  for (const [w, h, way] of screens.flatMap(([w, h]) => [
    [w, h, 1],
    [w, h, -1],
  ])) {
    const { rover, show } = stage(w, h);
    rover.direction = way;
    const edge = (0.5 * w) / h;
    const first = show('descent', turns - 1, 100).uniforms;
    expect(way * first.uBell[0] + first.uBell[2]).toBeLessThan(-edge);
    // Her bell points where she goes, also when you turn round.
    expect(way * first.uAwake[1]).toBeGreaterThan(0.95);
    rover.direction = -way;
    const near = show('descent', dives, 100).uniforms.uBell[1];
    const last = show('descent', tempo.descent - 0.4, 100).uniforms;
    expect(way * last.uBell[0] - last.uBell[2]).toBeGreaterThan(edge);
    expect(last.uBell[1]).toBeLessThan(near);
    expect(last.uMood[0]).toBe(0);
    expect(last.uSeed[1]).toBeLessThan(0.02);
    expect(last.uAwake[0]).toBe(0);
  }
});

test('she never slides backwards', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const [kind, from] of [
      ['descent', turns],
      ['greeting', 0.5],
    ] as const) {
      let x = -Infinity;
      for (let age = from; age < tempo[kind] - 2; age += 0.05) {
        // You brake, turn and speed up again: the camera moves you over the screen.
        const now = show(kind, age, 100, 19, 0.45 + 0.2 * Math.sin(age * 1.7)).uniforms.uBell[0];
        expect(now).toBeGreaterThan(x);
        x = now;
      }
    }
  }
});

test('she comes to where you are when she sets out, not to where you were before', () => {
  const met = (before: number, after: number) => {
    const { show } = stage();
    show('descent', 1, 100, 19, before);
    show('descent', turns - 1.1, 100, 19, before);
    show('descent', turns - 1.05, 100, 19, after);
    return show('descent', held, 100, 19, 0.9).uniforms.uBell[0];
  };
  expect(met(0.2, 0.4)).toBeCloseTo(met(0.4, 0.4), 5);
  expect(met(0.4, 0.2)).toBeLessThan(met(0.4, 0.4) - 0.1);
});

test('Still shows her young too', () => {
  const [out] = stage().show('descent', 5, 0).uniforms.uHeart;
  expect(out).toBeGreaterThan(0.1);
  expect(out).toBeLessThan(0.9);
});

test('nothing jumps, and every number stays finite', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[] | undefined,
        spot: number[] = [],
        before = 0,
        from = NaN;
      for (let i = 0; i < tempo[kind] * 30; i++) {
        const { uniforms, aura } = show(kind, i / 30, 100 + i / 30);
        // Song and animals follow her light.
        if (aura.power > 0.03 && from >= 0) expect(Math.abs(aura.x - from)).toBeLessThan(0.05);
        from = aura.power > 0.03 ? aura.x : NaN;
        for (const value of Object.values(uniforms)) expect([value].flat().every(Number.isFinite)).toBe(true);
        const all = [uniforms.uBell, uniforms.uHeart, uniforms.uSeed, uniforms.uAwake].flat();
        // The flower may change places only while it is dark.
        all.push(uniforms.uPool[3], uniforms.uMood[0]);
        if (last && uniforms.uPool[3] > 0.02 && before > 0.02)
          for (const k of [0, 1, 2]) expect(Math.abs(uniforms.uPool[k] - spot[k])).toBeLessThan(0.05);
        before = uniforms.uPool[3];
        spot = uniforms.uPool;
        if (last) for (let k = 0; k < all.length; k++) expect(Math.abs(all[k] - last[k])).toBeLessThan(0.12);
        last = i ? all : undefined;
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
    for (const name of ['uBell', 'uHeart', 'uPool', 'uMood', 'uSeed', 'uAwake'])
      expect(late[name]).toEqual(early[name]);
  }
});

test('in Still a turned screen gets its own waterline', () => {
  const { show, resize, rover } = stage(390, 844);
  show('descent', 10, 0);
  resize(844, 390);
  const { uniforms } = show('descent', 12, 0);
  expect(uniforms.uFrame.slice(0, 2)).toEqual([844 / 390, 390]);
  expect(uniforms.uMood[3]).toBeCloseTo(rover.surface(rover.x) / 390 - 0.2, 5);
});

test('she dissolves when you turn to something else', () => {
  const { show } = stage();
  const whole = show('descent', held, 100).aura.power;
  const half = show('descent', held, 100, 19, 0.42, 0.5);
  expect(Number(half.uniforms.uShow)).toBeCloseTo(0.5, 5);
  expect(half.aura.power).toBeCloseTo(whole / 2, 5);
  const gone = show('descent', held, 100, 19, 0.42, 0);
  expect(gone.visible).toBe(false);
  expect(gone.glows).toBe(false);
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      expect(uniforms.uMood[0] + uniforms.uMood[2] + uniforms.uPool[3] + uniforms.uAwake[0]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  const gone = show(undefined, 0, 101);
  expect(gone.visible).toBe(false);
  expect(gone.glows).toBe(false);
  expect(show('descent', held, 100).glows).toBe(true);
  expect(gone.aura.power).toBe(0);
});
