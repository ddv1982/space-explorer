import { expect, test } from 'bun:test';
import { answers, bows, leaves } from '../src/config/wonders/crystalStag';
import { wonderStage } from './helpers/wonderStage';

const { livingChoir } = await import('../src/scenes/surface/wonders/livingChoir');
const tempo = { ripple: 11, gaze: 28, descent: 40, greeting: 17, met: bows + 3 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingChoir }, 7, width, height);
const legs = ['uKneeA', 'uKneeB', 'uKneeC', 'uKneeD'];
const screens = [
  [240, 1500],
  [320, 568],
  [390, 844],
  [844, 390],
  [1280, 720],
  [3840, 1080],
];

test('all of it stands in the picture when it bows, wherever you are', () => {
  for (const [w, h] of screens)
    for (const at of [0.1, 0.42, 0.9])
      for (const way of [1, -1])
        for (const time of [0, 100]) {
          const { rover, show } = stage(w, h);
          rover.direction = way;
          for (let age = bows; age < leaves; age += 0.5) {
            const { uStag, uHead, uGlow } = show('descent', age, time, 20, at).uniforms;
            const [x, , size, looks] = uStag;
            expect(looks).toBe(way);
            // From its tail to the tips of its antlers.
            expect(way * x - 0.47 * size).toBeGreaterThan((-0.5 * w) / h);
            expect(way * x + 0.88 * size).toBeLessThan((0.5 * w) / h);
            expect(uGlow[3]).toBeGreaterThan(0.9);
            if (age > bows + 2 && age < leaves - 4) expect(uHead[1]).toBeLessThan(0.3);
          }
        }
});

test('when it lifts its head it stands ahead of you and looks at you', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1]) {
      const { rover, show } = stage(w, h);
      rover.direction = way;
      const grazing = show('gaze', 6, 100).uniforms.uHead[1];
      const { uStag, uHead } = show('gaze', 16, 100).uniforms;
      expect(uHead[1]).toBeGreaterThan(grazing + 0.4);
      expect(uStag[3]).toBe(-way);
      expect(way * uStag[0]).toBeGreaterThan(0);
      expect(way * uStag[0] + 0.47 * uStag[2]).toBeLessThan((0.5 * w) / h);
      expect(way * uStag[0] - 0.9 * uStag[2]).toBeGreaterThan((-0.5 * w) / h);
    }
});

test('its hooves stay on the ground while they carry it, and its knees never come apart', () => {
  const { show } = stage();
  let last: Record<string, number[]> | undefined;
  for (let age = 5; age < 12; age += 1 / 60) {
    const u = show('descent', age, 100).uniforms;
    if (last)
      for (const leg of legs) {
        const [, , x, y] = u[leg],
          [, , wasX, wasY] = last[leg];
        if (y < -0.6799 && wasY < -0.6799)
          expect(Math.abs(u.uStag[0] + x * u.uStag[2] - last.uStag[0] - wasX * u.uStag[2])).toBeLessThan(0.0006);
      }
    last = u;
    // Never more than two hooves in the air.
    expect(legs.filter((leg) => u[leg][3] > -0.66).length).toBeLessThan(3);
    for (const [leg, upper, lower] of [
      ['uKneeA', 0.33, 0.31],
      ['uKneeB', 0.255, 0.285],
    ] as const) {
      const [kx, ky, fx, fy] = u[leg];
      const hip = leg === 'uKneeA' ? [0.23, -0.06] : [-0.2, -0.2];
      expect(Math.hypot(kx - hip[0], ky - hip[1])).toBeCloseTo(upper, 3);
      expect(Math.hypot(fx - kx, fy - ky)).toBeCloseTo(lower, 3);
    }
  }
});

test('neither of them ever walks backwards, also when you turn', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1]) {
      const { rover, show } = stage(w, h);
      rover.direction = way;
      show('descent', 2.9, 100);
      let x = -Infinity,
        small = -Infinity;
      for (let age = 3; age < 39; age += 0.05) {
        if (age > 14) rover.direction = -way;
        const { uStag, uYoung } = show('descent', age, 100, 19, 0.45 + 0.2 * Math.sin(age * 1.7)).uniforms;
        expect(way * uStag[0]).toBeGreaterThanOrEqual(x - 1e-9);
        expect(way * uYoung[0]).toBeGreaterThanOrEqual(small - 1e-9);
        x = way * uStag[0];
        small = way * uYoung[0];
      }
    }
});

test('the voice of a child has a child, that stands close when it sings', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    expect(show('descent', bows, 100).uniforms.uYoung[2]).toBe(0);
    const { uStag, uYoung } = show('descent', answers + 1, 100).uniforms;
    expect(uYoung[2]).toBe(1);
    expect(uYoung[1]).toBeLessThan(0.55 * uStag[2]);
    expect(Math.abs(uYoung[0] - uStag[0])).toBeLessThan(0.2 * uStag[2]);
    // It holds up its head to sing.
    expect(uYoung[3]).toBe(1);
  }
});

test('later both cross the picture far away', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (let age = 3; age < 14; age++) {
      const { uStag, uYoung } = show('greeting', age, 100).uniforms;
      expect(Math.abs(uStag[0]) + 0.6 * uStag[2]).toBeLessThan((0.5 * w) / h);
      expect(Math.abs(uYoung[0]) + uYoung[1]).toBeLessThan((0.5 * w) / h);
      expect(uStag[2]).toBeLessThan(0.11);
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
        // Song and animals follow its light.
        if (aura.power > 0.03 && from >= 0) expect(Math.abs(aura.x - from)).toBeLessThan(0.05);
        from = aura.power > 0.03 ? aura.x : NaN;
        for (const value of Object.values(uniforms)) expect([value].flat().every(Number.isFinite)).toBe(true);
        const all = [uniforms.uStag, uniforms.uHead, uniforms.uGlow, uniforms.uMood[0], uniforms.uMood[1]].flat();
        for (const leg of legs) all.push(...uniforms[leg]);
        if (last) for (let k = 0; k < all.length; k++) expect(Math.abs(all[k] - last[k])).toBeLessThan(0.1);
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
    const late = show(kind, tempo[kind] / 2, 0, 19, 0.6);
    expect(Number(early.uniforms.uShow)).toBeLessThan(Number(late.uniforms.uShow));
    for (const name of ['uMood', 'uStag', 'uHead', 'uGlow', 'uYoung', ...legs])
      expect(late.uniforms[name]).toEqual(early.uniforms[name]);
    expect(late.spot).toEqual(early.spot);
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.05, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      expect(uniforms.uMood[0] + uniforms.uMood[1] + uniforms.uGlow[3]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', answers, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible || gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});
