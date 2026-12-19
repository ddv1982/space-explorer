import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { iceLife } from '../src/scenes/surface/expeditions/leviathan';
import { Rover } from '../src/systems/exploration/rover';
import { cargo, circumference, landings } from '../src/systems/exploration/survey';
import { depth } from '../src/systems/exploration/forces';

const mira = surfaces.find(({ event }) => event === 'leviathan')!;
function shoal() {
  const rover = new Rover(mira, cargo([]), 6100);
  rover.relocate(8300);
  const tick = iceLife(rover);
  const ice = [0, 0, 0, 0];
  let time = 0;
  return {
    rover,
    ice,
    advance(seconds: number, family = false) {
      for (let frame = 0; frame < seconds * 60; frame++) tick((time += 1 / 60), ice, family);
      if (!seconds) tick(time, ice, family);
    },
  };
}

test('A breach holds the shadow back for the next clear stretch, only once per landing', () => {
  const { rover, ice, advance } = shoal();
  advance(6, true);
  expect(ice[0]).toBe(0);
  expect(ice[1]).toBeLessThan(0.001);
  rover.relocate(11100);
  advance(1);
  expect(ice[0]).toBe(0);
  expect(ice[1]).toBe(0);
  rover.relocate(15500);
  advance(2.5);
  expect(ice[0]).toBeCloseTo(0.5);
  advance(0);
  expect(ice[0]).toBeCloseTo(0.5);
  advance(3);
  rover.relocate(8300);
  advance(1);
  expect(ice[0]).toBe(1);
});

test('A thrust or boost lap from each pad leaves a clear window in either direction', () => {
  for (const pad of landings)
    for (const drive of [1, -1])
      for (const boost of [false, true]) {
        const rover = new Rover(mira, cargo([]), pad);
        const ice = [0, 0, 0, 0];
        const tick = iceLife(rover);
        let family = 0,
          crossings = 0;
        for (let i = 1; i <= 4500 && Math.abs(rover.travel) < circumference; i++) {
          rover.step(1 / 30, { drive, boost, lift: 0, brake: false });
          if (Math.abs(rover.travel) > 500) family += 1 / 30;
          const before = ice[0];
          tick(i / 30, ice, (family > 0 && family < 14) || depth(mira, rover.x) > 0);
          if (before < 0.5 && ice[0] >= 0.5) {
            expect(ice[1]).toBeGreaterThan(0.98);
            crossings++;
          }
        }
        expect(crossings).toBe(1);
      }
});

test('Still shows a resting school. A turn leads it across the hull and thrust scatters it', () => {
  const { rover, ice, advance } = shoal();
  advance(0);
  expect(ice[2]).toBe(1);
  expect(ice[3]).toBeGreaterThan(rover.x);
  advance(6);
  rover.direction = -1;
  advance(0.1);
  expect(ice[3]).toBeGreaterThan(rover.x);
  advance(1);
  expect(ice[3]).toBeLessThan(rover.x);
  expect(ice[2]).toBeGreaterThan(0.99);
  rover.speed = -60;
  advance(0.5);
  expect(ice[2]).toBeLessThan(0.2);
});
