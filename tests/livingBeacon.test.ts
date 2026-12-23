import { expect, test } from 'bun:test';
import { finds, greets, scatters } from '../src/config/wonders/sandShip';
import { wonderStage } from './helpers/wonderStage';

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
    }
  }
});

test('nothing jumps, and every number stays finite', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[] | undefined,
        place: number[] = [];
      for (let i = 0; i < tempo[kind] * 30; i++) {
        const { uniforms } = show(kind, i / 30, 100 + i / 30);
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
