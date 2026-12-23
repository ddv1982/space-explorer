import { expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../src/config/surfaces';
import type { Light } from '../src/scenes/surface/light';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';
import { type Appearance, Visitor } from '../src/systems/exploration/visitor';

mock.module('phaser', () => ({ default: {} }));
const { livingCity } = await import('../src/scenes/surface/wonders/livingCity');
const tempo = { ripple: 11, gaze: 28, descent: 37, greeting: 15, met: 17 };

function stage(width = 1280, height = 720) {
  const uniforms: Record<string, number[] | number> = {};
  let visible = false;
  const water = {
    setDepth: () => water,
    setPosition: () => water,
    setScale: () => water,
    setVisible(on: boolean) {
      visible = on;
      return water;
    },
    setUniform(name: string, value: number[] | number) {
      uniforms[name] = Array.isArray(value) ? [...value] : value;
      return water;
    },
  };
  const scene = { scale: { width, height }, add: { shader: () => water } } as unknown as Phaser.Scene;
  const visitor = new Visitor(2, tempo);
  const rover = new Rover(surfaces[1], cargo([]), 1500);
  const view = livingCity(scene, rover, visitor);
  view.draw();
  return {
    visitor,
    rover,
    show(kind: Appearance | undefined, age: number, time: number, presence = 1, crop = [0.36, 0.875, 0.3, 0.06]) {
      if (kind) visitor.pose(kind, age);
      else visitor.kind = undefined;
      visitor.presence = presence;
      const aura = { x: 0, power: 0, hush: 0, gaze: false, busy: false };
      view.shine(900, 1, {
        aura,
        view: crop,
        time,
        day: 0,
        weight: (i: number) => Number(i === 1),
      } as unknown as Light);
      return { visible, uniforms: { ...uniforms } as Record<string, number[]>, aura };
    },
  };
}

test('Still holds one picture of each appearance and only fades it', () => {
  const { show } = stage();
  for (const kind of ['ripple', 'gaze', 'descent', 'greeting'] as const) {
    const early = show(kind, 1, 0).uniforms,
      late = show(kind, tempo[kind] / 2, 0).uniforms;
    expect(Number(early.uShow)).toBeLessThan(Number(late.uShow));
    for (const name of ['uBody', 'uLit', 'uEye', 'uTail', 'uNight']) expect(late[name]).toEqual(early[name]);
  }
  expect(show('greeting', 7, 0).uniforms.uTail[1]).toBeGreaterThan(0.5);
  expect(show('descent', 7, 0).uniforms.uEye[0]).toBeGreaterThan(0.5);
});

test('steering does not move the eye or its light in Still', () => {
  const { show, rover, visitor } = stage();
  const before = show('descent', 14, 0).uniforms;
  rover.speed = 300;
  rover.x += 60;
  visitor.trail = 200;
  const after = show('descent', 15, 0).uniforms;
  expect(after.uEye).toEqual(before.uEye);
  expect(after.uLit).toEqual(before.uLit);
  // With motion it does follow.
  show('descent', 15, 40);
  expect(show('descent', 15, 40.1).uniforms.uEye[1]).not.toBe(before.uEye[1]);
});

test('an interrupted appearance dissolves as a whole and then lets go of the water', () => {
  const { show } = stage();
  const whole = show('gaze', 12, 50),
    half = show('gaze', 12, 50, 0.5);
  expect(half.uniforms.uBody).toEqual(whole.uniforms.uBody);
  expect(Number(half.uniforms.uShow)).toBeCloseTo(0.5);
  expect(half.aura.power).toBeCloseTo(whole.aura.power / 2);
  expect(show(undefined, 0, 51).visible).toBe(false);
});

test('the eye keeps a finite size in a very low, wide window', () => {
  const { show } = stage(3000, 300);
  const { uEye } = show('descent', 15, 40, 1, [1, 0.1, 0, 0.5]).uniforms;
  expect(uEye[2]).toBeGreaterThan(0);
  expect(uEye[2]).toBeLessThan(10);
  expect(uEye.every(Number.isFinite)).toBe(true);
});
