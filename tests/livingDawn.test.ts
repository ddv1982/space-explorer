import { expect, spyOn, test } from 'bun:test';
import { burns, lands, leaves, looks } from '../src/config/wonders/dawnOwl';
import type { Light } from '../src/scenes/surface/light';
import type { Voice } from '../src/scenes/surface/wonders/wonder';
import { wonderStage } from './helpers/wonderStage';

const { livingDawn } = await import('../src/scenes/surface/wonders/livingDawn');
const { owlSong } = await import('../src/scenes/surface/wonders/owlSong');
const { audioManager } = await import('../src/systems/AudioManager');
const tempo = { ripple: 11, gaze: 32, descent: 42, greeting: 19, met: looks + 6 };
const kinds = ['ripple', 'gaze', 'descent', 'greeting'] as const;
const animals = ['gaze', 'descent', 'greeting'] as const;
const names = ['uFrame', 'uMood', 'uBody', 'uHead', 'uEye', 'uWing', 'uLamp', 'uHill', 'uSun'];
const stage = (width?: number, height?: number) => wonderStage({ tempo, view: livingDawn }, 14, width, height);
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
  [3840, 480],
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
/** The highest tip of its ears, as the shader places them. */
function high({ uBody, uHead, uLamp }: Numbers) {
  const [yaw, nod, tilt, up] = uHead;
  const tips = [-1, 1].map((side) => {
    const e = uLamp[3];
    const m = [side * (0.6 + 0.24 * e), 0.7 + 0.62 * e, 0.1 - 0.05 * e];
    const y = m[1] * Math.cos(nod) + m[2] * Math.sin(nod),
      z = m[2] * Math.cos(nod) - m[1] * Math.sin(nod);
    const x = (m[0] * Math.cos(yaw) + z * Math.sin(yaw)) * 0.74;
    return x * Math.sin(tilt) + y * 0.6 * Math.cos(tilt);
  });
  return uBody[1] + uBody[2] * (1.83 + up + Math.max(0.6, ...tips));
}
/** Its widest part when its wings are folded. */
const far = ({ uBody }: Numbers) => Math.abs(uBody[0]) + 0.95 * uBody[2];
const sits = (kind: string, age: number) => kind !== 'descent' || (age > lands + 2.6 && age < leaves);

test('it is whole in the picture and below the buttons, also while you fly and the painting moves', () => {
  for (const [w, h] of screens)
    for (const way of [1, -1])
      for (const pace of [-0.05, 0, 0.05])
        for (const kind of animals) {
          const { rover, show, sight } = stage(w, h);
          rover.direction = way;
          for (let age = 0.1; age < tempo[kind]; age += 0.37) {
            sight.view = crop(w, h, Math.max(0, Math.min(1, (pace < 0 ? 0.9 : 0.1) + pace * age)));
            const { uniforms } = show(kind, age, 100 + age);
            if (!sits(kind, age)) continue;
            expect(far(uniforms)).toBeLessThan((0.5 * w) / h);
            expect(high(uniforms)).toBeLessThan(roof(w, h));
          }
        }
});

test('where the land is high it sits lower behind it, and stays below the buttons', () => {
  for (const [w, h] of screens)
    for (const kind of animals) {
      const { show, sight } = stage(w, h);
      sight.floor = 0.25;
      for (let age = 0.1; age < tempo[kind]; age += 0.37) {
        const { uniforms } = show(kind, age, 100 + age);
        if (!sits(kind, age)) continue;
        expect(high(uniforms)).toBeLessThan(roof(w, h));
        // Its eyes are still in the picture.
        expect(uniforms.uBody[1] + 1.8 * uniforms.uBody[2]).toBeGreaterThan(-0.5);
      }
    }
});

test('a slightly wider window does not throw it up or down', () => {
  for (const age of [lands - 0.2, 14, leaves + 2.8]) {
    const { show, sight, resize } = stage();
    show('descent', age - 1, 100);
    // It still lags behind the land.
    sight.floor = 0.8;
    show('descent', age - 0.7, 100.3);
    const before = show('descent', age, 101).uniforms.uBody[1];
    resize(1281, 720);
    expect(Math.abs(show('descent', age + 0.001, 101.001).uniforms.uBody[1] - before)).toBeLessThan(0.004);
  }
});

test('when it greets you, another window does not move it to where you are now', () => {
  const { rover, show, resize } = stage();
  show('greeting', 0.1, 100, 19, 0.46);
  const before = show('greeting', 8, 108, 19, 0.34).uniforms.uBody[0];
  resize(1281, 720);
  expect(Math.abs(show('greeting', 8.03, 108.03, 19, 0.34).uniforms.uBody[0] - before)).toBeLessThan(0.01);
  expect(rover.direction).toBe(1);
});

test('you hear nothing when the shadow goes by, and nothing when it comes', () => {
  const loud: number[] = [];
  const voice = () => {
    const mine = loud.push(0) - 1;
    return (strength: number) => void (loud[mine] = strength);
  };
  const { visitor } = stage();
  const notes = spyOn(audioManager, 'playDiscoveryNote').mockImplementation(() => {});
  const song = owlSong(voice as unknown as Voice, [0, 4, 7], visitor);
  const hear = (kind: 'ripple' | 'descent', age: number) => {
    visitor.pose(kind, age);
    song.update({ aura: { x: 0.5 } } as Light, age);
    return Math.max(...loud.map(Math.abs));
  };
  for (let age = 0; age < tempo.ripple; age += 0.05) expect(hear('ripple', age)).toBe(0);
  for (let age = 0; age < lands - 0.1; age += 0.05) expect(hear('descent', age)).toBe(0);
  expect(notes).not.toHaveBeenCalled();
  expect(hear('descent', looks + 1.7)).toBeGreaterThan(0.02);
  notes.mockRestore();
});

test('it sits on the land, also when you drive on in Still', () => {
  for (const kind of animals)
    for (const time of [0, 100]) {
      const { show, sight } = stage();
      const at = (age: number) => show(kind, age, time && time + age).uniforms.uBody[1];
      at(16);
      // The land is not level there.
      expect(Math.abs(at(16.1) - (0.5 - sight.floor))).toBeLessThan(0.2);
      const before = at(16.1);
      sight.floor = 0.8;
      for (let age = 16.2; age < 18.9; age += 0.1) at(age);
      expect(before - at(18.9)).toBeGreaterThan(0.08);
    }
});

test('bumps in the road do not throw it up and down', () => {
  const { show, sight } = stage();
  let last = show('descent', 14, 100).uniforms.uBody[1];
  for (let i = 1; i < 120; i++) {
    sight.floor = 0.7 + 0.03 * Math.sin(i / 4);
    const now = show('descent', 14 + i / 30, 100 + i / 30).uniforms.uBody[1];
    expect(Math.abs(now - last)).toBeLessThan(0.0012);
    last = now;
  }
});

test('first it is a hill, then its head turns round and two lamps burn in it', () => {
  const { show } = stage();
  const at = (age: number) => show('gaze', age, 100 + age).uniforms;
  for (const age of [3, 7, 28.5]) {
    expect(Math.abs(at(age).uHead[0])).toBeGreaterThan(2.6);
    expect(at(age).uEye[0] + at(age).uEye[1]).toBe(0);
    expect(at(age).uLamp[3]).toBe(0);
  }
  expect(Math.abs(at(18).uHead[0])).toBeLessThan(0.4);
  expect(at(18).uEye[0]).toBe(1);
  // Its eyes open only after it has turned to you.
  for (let age = 7; age < 14; age += 0.1) if (at(age).uEye[0] > 0) expect(Math.abs(at(age).uHead[0])).toBeLessThan(0.6);
});

test('it turns its face to the side where you are', () => {
  for (const way of [1, -1]) {
    const { rover, show } = stage();
    rover.direction = way;
    show('gaze', 0.1, 100);
    const { uBody, uHead } = show('gaze', 18, 118).uniforms;
    expect(Math.sign(uBody[0])).toBe(way);
    expect(Math.sign(uHead[0])).toBe(-way);
  }
});

test('its lamps are lit one by one, fourteen in all, after it has looked at you', () => {
  const { show } = stage();
  const at = (age: number) => show('descent', age, 100 + age).uniforms;
  expect(at(looks + 0.5).uEye[0]).toBe(1);
  expect(at(burns).uLamp[0]).toBe(0);
  let last = 0;
  for (let age = burns; age < burns + 11; age += 0.1) {
    expect(at(age).uLamp[0]).toBeGreaterThanOrEqual(last);
    last = at(age).uLamp[0];
  }
  expect(last).toBe(14);
  expect(at(leaves + 3).uLamp[1]).toBe(0);
});

test('it lands with open wings, folds them, and is gone before the end', () => {
  const { show } = stage();
  const at = (age: number) => show('descent', age, 100 + age).uniforms;
  expect(at(lands - 1).uWing[0]).toBe(1);
  for (const age of [lands + 3, 20, leaves - 0.1]) expect(at(age).uWing[0]).toBe(0);
  expect(at(leaves + 2).uWing[0]).toBe(1);
  // Its feet and its tail never show below the land while the mist is gone.
  expect(at(20).uWing[2]).toBe(1);
  expect(at(leaves + 7).uBody[3]).toBe(0);
});

test('nothing jumps, and every number stays finite', () => {
  for (const [w, h] of screens) {
    const { show } = stage(w, h);
    for (const kind of kinds) {
      let last: number[] | undefined;
      for (let i = 0; i < tempo[kind] * 60; i++) {
        const { uniforms, aura } = show(kind, i / 60, 100 + i / 60);
        expect(names.every((name) => uniforms[name].every(Number.isFinite))).toBe(true);
        const { uMood, uBody, uHead, uWing, uLamp, uHill, uSun } = uniforms;
        const now = [...uMood, ...uBody, ...uHead, ...uWing, ...uLamp, ...uHill, ...uSun, aura.power];
        if (last) for (let k = 0; k < now.length; k++) expect(Math.abs(now[k] - last[k])).toBeLessThan(0.11);
        last = i ? now : undefined;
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
            const { uBody, uHead } = show(kind, age, 100 + age).uniforms;
            const now = [uBody[0], uBody[1], uBody[2], 0.3 * uHead[0]];
            if (last && age > moment - 0.1)
              for (let i = 0; i < 4; i++) expect(Math.abs(now[i] - last[i])).toBeLessThan(0.06);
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
      for (const at of [0.1, 0.5, 0.9])
        for (const kind of ['gaze', 'descent'] as const) {
          const { rover, show, sight, resize } = stage(w, h);
          rover.direction = way;
          const pose = (wide: number, tall: number, age: number) => {
            resize(wide, tall);
            sight.view = crop(wide, tall, at);
            return (show(kind, age, 100 + age).uniforms.uBody[0] * tall) / wide;
          };
          for (let age = 0.1; age < 18; age += 0.1) pose(w, h, age);
          const before = pose(w, h, 18);
          rover.direction = -way;
          expect(pose(h, w, 18.03) * before).toBeGreaterThan(-0.001);
          expect(pose(w, h, 19)).toBeCloseTo(before, 2);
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
          const { uniforms } = show(kind, 14 + i / 30, 100 + i / 30);
          expect(far(uniforms)).toBeLessThan((0.5 * w) / 720 + 0.002);
          expect(high(uniforms)).toBeLessThan(roof(w, 720) + 0.12);
          if (last) for (const k of [0, 2]) expect(Math.abs(uniforms.uBody[k] - last[k])).toBeLessThan(0.02);
          last = uniforms.uBody;
        }
      }
});

test('it keeps a size in a window that is hardly there', () => {
  const { show } = stage(800, 120);
  for (const kind of animals)
    for (let age = 0.1; age < tempo[kind]; age += 0.5) {
      const { uBody } = show(kind, age, 100 + age).uniforms;
      expect(uBody[2]).toBeGreaterThan(0.002);
    }
});

test('Still holds one picture of each appearance and only fades it', () => {
  for (const kind of kinds) {
    const { show, rover, sight } = stage();
    const early = show(kind, 1, 0).uniforms;
    rover.x += 1960;
    rover.direction = -1;
    sight.zoom = 0.75;
    if (kind === 'ripple' || kind === 'greeting') sight.view = [0.8, 0.875, 0.18, 0.06];
    const late = show(kind, tempo[kind] / 2, 0, 19, 0.6).uniforms;
    expect(early.uSun[3]).toBeLessThan(late.uSun[3]);
    early.uSun[3] = late.uSun[3];
    // Only the land carries it, and that also decides how large it can be.
    early.uBody[1] = late.uBody[1];
    if (kind === 'gaze' || kind === 'descent') {
      expect(Math.abs(early.uBody[2] - late.uBody[2])).toBeLessThan(0.03);
      early.uBody[2] = late.uBody[2];
      early.uBody[0] = late.uBody[0];
    }
    for (const name of names) expect(late[name]).toEqual(early[name]);
  }
});

test('every appearance starts and ends without a trace', () => {
  const { show } = stage();
  for (const kind of kinds)
    for (const age of [0.03, tempo[kind] - 0.02]) {
      const { uniforms, aura } = show(kind, age, 100);
      expect(uniforms.uMood[0] + uniforms.uMood[3] + uniforms.uBody[3]).toBeLessThan(0.02);
      expect(aura.power).toBeLessThan(0.02);
    }
  expect(show('descent', burns + 10, 100).glows).toBe(true);
  const gone = show(undefined, 0, 101);
  expect(gone.visible || gone.glows).toBe(false);
  expect(gone.aura.power).toBe(0);
});
