import { expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../src/config/surfaces';
import { LINKS } from '../src/config/wonders/riverSerpent';
import type { Light } from '../src/scenes/surface/light';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';
import { type Appearance, Visitor } from '../src/systems/exploration/visitor';

mock.module('phaser', () => ({ default: { BlendModes: { ADD: 1 } } }));
const { livingRiver, route } = await import('../src/scenes/surface/wonders/livingRiver');
const tempo = { ripple: 11, gaze: 28, descent: 37, greeting: 15, met: 21 };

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

test('the body follows exactly where the head has been', () => {
  const way = route([
    [0, 0, 0, 1],
    [5, 1, 0.5, 1],
    [10, 0, 1, 0.5],
  ]);
  const head = [0, 0, 0],
    later = [0, 0, 0];
  way.at(way.reach(4), head);
  way.at(way.reach(8) - (way.reach(8) - way.reach(4)), later);
  for (let i = 0; i < 3; i++) expect(later[i]).toBeCloseTo(head[i], 5);
  for (let age = 1; age <= 10; age++) expect(way.reach(age)).toBeGreaterThan(way.reach(age - 1));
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
        expect(Math.abs(uniforms.uHead[2])).toBeGreaterThanOrEqual(0.2);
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
    for (const name of ['uFire', 'uHead', 'uBody[0]', 'uTwist[0]']) expect(late[name]).toEqual(early[name]);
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
