import { expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../src/config/surfaces';
import { LINKS } from '../src/config/wonders/riverSerpent';
import type { Light } from '../src/scenes/surface/light';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';
import { type Appearance, Visitor } from '../src/systems/exploration/visitor';

mock.module('phaser', () => ({ default: { BlendModes: { ADD: 1 } } }));
const { livingRiver } = await import('../src/scenes/surface/wonders/livingRiver');
const { wonder } = await import('../src/scenes/surface/wonders/embers');
const { drawable } = await import('../src/scenes/surface/wonders/wonder');
const { tempo } = wonder;

function stage(width = 1280, height = 720) {
  const uniforms: Record<string, number[] | number> = {};
  let visible = false;
  const part = () => {
    const image: Record<string, unknown> = { visible: false };
    for (const name of ['BlendMode', 'Tint', 'Depth', 'Position', 'DisplaySize', 'Alpha', 'Scale'])
      image['set' + name] = () => image;
    image.setVisible = (on: boolean) => {
      image.visible = on;
      return image;
    };
    return image;
  };
  const river = part();
  river.setVisible = (on: boolean) => {
    visible = on;
    return river;
  };
  river.setUniform = (name: string, value: number[] | number) => {
    uniforms[name] = Array.isArray(value) ? [...value] : value;
    return river;
  };
  const scene = { scale: { width, height }, add: { shader: () => river, image: part } } as unknown as Phaser.Scene;
  const visitor = new Visitor(3, tempo);
  const rover = new Rover(surfaces[2], cargo([]), 1500);
  const view = livingRiver(scene, rover, visitor);
  const aura = { x: 0, power: 0, hush: 0, gaze: false, busy: false };
  const light = (time: number) =>
    ({
      aura,
      view: [0.36, 0.875, 0.3, 0.06],
      time,
      day: 0,
      weight: (i: number) => Number(i === 1),
    }) as unknown as Light;
  view.shine(900, 1, light(0));
  view.draw(900, 600, 1, light(0));
  return {
    visitor,
    rover,
    show(kind: Appearance | undefined, age: number, time: number, presence = 1) {
      if (kind) visitor.pose(kind, age);
      else visitor.kind = undefined;
      visitor.presence = presence;
      view.shine(900, 1, light(time));
      return { visible, uniforms: { ...uniforms } as Record<string, number[]>, aura: { ...aura } };
    },
  };
}

const links = ({ uniforms }: { uniforms: Record<string, number[]> }) =>
  Array.from({ length: LINKS }, (_, i) => uniforms['uBody[0]'].slice(i * 4, i * 4 + 4));

test('the body goes where the head has been', () => {
  const { show } = stage();
  for (let age = 14; age < 26; age++) {
    const [[x, y]] = links(show('descent', age, 50 + age));
    const later = links(show('descent', age + 2, 52 + age));
    expect(Math.min(...later.map(([u, v]) => Math.hypot(u - x, v - y)))).toBeLessThan(0.1);
  }
});

test('its back rises out of the lava in the middle of every screen', () => {
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ]) {
    const { show } = stage(width, height);
    for (let age = 8; age <= 21; age++) {
      const frame = show('gaze', age, 50 + age);
      const body = links(frame);
      const seen = body.filter(([x]) => Math.abs(x) < width / height / 2);
      expect(Math.max(...seen.map(([, y, r]) => y + r)) - frame.uniforms.uFrame[3]).toBeGreaterThan(0.025);
      for (let i = 1; i < LINKS; i++) expect(body[i][0] - body[i - 1][0]).toBeGreaterThan(0.008);
    }
  }
});

test('the whole head stays in the picture while it looks, wherever the pilot is', () => {
  for (const [width, height] of [
    [320, 926],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1280, 720],
    [3440, 1440],
  ])
    for (const away of [-0.2, 0, 0.2]) {
      const { show, rover } = stage(width, height);
      rover.x = 900 + (0.5 + away) * width;
      for (let age = 14; age <= 23; age += 0.25) {
        const { uHead, uLook, 'uBody[0]': body } = show('descent', age, 50 + age).uniforms;
        const snout = body[0] + uHead[0] * body[2] * 3.8;
        expect(Math.abs(snout)).toBeLessThan(width / height / 2);
        expect(Math.hypot(...uLook)).toBeLessThanOrEqual(1.001);
      }
    }
});

test('the head turns over in several pictures at every frame rate', () => {
  for (const rate of [60, 30, 10]) {
    const { show } = stage();
    let last = show('descent', 0, 100).uniforms.uHead[2];
    for (let i = 1; i / rate < tempo.descent; i++) {
      const next = show('descent', i / rate, 100 + i / rate).uniforms.uHead[2];
      expect(Math.abs(next - last)).toBeLessThan(0.35);
      last = next;
    }
  }
});

test('the head and its light never jump during the descent', () => {
  const { show } = stage();
  let last = show('descent', 0, 100);
  for (let age = 1 / 60; age < tempo.descent; age += 1 / 60) {
    const next = show('descent', age, 100 + age);
    if (age > 6) {
      expect(
        Math.hypot(
          ...links(next)[0]
            .slice(0, 2)
            .map((v, i) => v - links(last)[0][i])
        )
      ).toBeLessThan(0.02);
    }
    expect(Math.abs(next.aura.power - last.aura.power)).toBeLessThan(0.05);
    last = next;
  }
  expect(last.aura.power).toBeLessThan(0.02);
});

test('its eye follows the pilot', () => {
  const { show, rover } = stage();
  const at = (x: number) => {
    rover.x = 900 + x * 1280;
    return show('descent', 20, 70).uniforms.uLook[0];
  };
  expect(at(0.7)).toBeGreaterThan(at(0.3));
});

test('a graphics chip that is too old gets the world without it', () => {
  const chip = (vectors: number, precision: number) =>
    ({
      getParameter: () => vectors,
      getShaderPrecisionFormat: () => ({ precision }),
    }) as unknown as WebGLRenderingContext;
  expect(drawable(chip(224, 23), wonder)).toBe(true);
  expect(drawable(chip(128, 23), wonder)).toBe(true);
  expect(drawable(chip(64, 23), wonder)).toBe(false);
  expect(drawable(chip(224, 0), wonder)).toBe(false);
});

test('every link stays finite and whole on wide and narrow screens', () => {
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
    [3440, 1440],
  ]) {
    const { show } = stage(width, height);
    for (const kind of ['ripple', 'gaze', 'descent', 'greeting'] as const)
      for (let age = 0; age <= tempo[kind]; age += 0.5) {
        const { uniforms, aura } = show(kind, age, 50 + age);
        for (const name of ['uFire', 'uHead', 'uBody[0]', 'uTwist[0]'])
          expect(uniforms[name].every(Number.isFinite)).toBe(true);
        expect(uniforms['uBody[0]']).toHaveLength(LINKS * 4);
        expect(Math.hypot(uniforms.uHead[0], uniforms.uHead[1])).toBeCloseTo(1);
        // The head shader divides by its roll.
        expect(Math.abs(uniforms.uHead[2])).toBeGreaterThanOrEqual(0.06);
        expect(aura.power).toBeGreaterThanOrEqual(0);
        expect(aura.power).toBeLessThanOrEqual(1);
      }
    // It looks at you from inside the picture.
    const [x, y] = show('descent', 20, 200).uniforms['uBody[0]'];
    expect(Math.abs(x)).toBeLessThan(width / height / 2);
    expect(Math.abs(y)).toBeLessThan(0.3);
  }
});

test('Still holds one picture of each appearance and only fades it', () => {
  const { show, rover } = stage();
  for (const kind of ['ripple', 'gaze', 'descent', 'greeting'] as const) {
    const early = show(kind, 1, 0).uniforms;
    rover.speed = 200;
    rover.x += 40;
    const late = show(kind, tempo[kind] / 2, 0).uniforms;
    expect(Number(early.uShow)).toBeLessThan(Number(late.uShow));
    for (const name of ['uFire', 'uHead', 'uLook', 'uBody[0]', 'uTwist[0]']) expect(late[name]).toEqual(early[name]);
  }
});

test('an interrupted appearance dissolves as a whole', () => {
  const { show } = stage();
  const whole = show('descent', 19, 50),
    half = show('descent', 19, 50, 0.5);
  expect(half.uniforms['uBody[0]']).toEqual(whole.uniforms['uBody[0]']);
  expect(Number(half.uniforms.uShow)).toBeCloseTo(0.5);
  expect(show(undefined, 0, 51).visible).toBe(false);
});
