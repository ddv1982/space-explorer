import { expect, test } from 'bun:test';
import { sights } from '../src/config/sights';
import { surfaces } from '../src/config/surfaces';
import { ventPositions } from '../src/config/vents';
import { canyon } from '../src/systems/exploration/geography/embers';
import { Rover } from '../src/systems/exploration/rover';
import { cargo, landings } from '../src/systems/exploration/survey';

const world = surfaces.find((surface) => surface.event === 'embers')!;
const coast = { drive: 0, brake: false, boost: false, lift: 0 };
const brake = { ...coast, brake: true };
const dt = 1 / 60;

test('Each approach spends six seconds within the walls and clears the mouth before the valley landmarks', () => {
  const upgrades = cargo(surfaces.map(() => 255));
  for (const drive of [1, -1]) {
    const rover = new Rover(world, upgrades, drive > 0 ? landings[0] : landings[1]);
    let inside = 0,
      opening = 0;
    const input = { ...coast, drive };
    for (let i = 0; i < 1800; i++) {
      rover.step(dt, input);
      const wall = canyon(rover.x);
      if (wall === 1) inside += dt;
      else if (inside && wall > 0) opening += dt;
      else if (inside) break;
    }
    expect(inside).toBeGreaterThan(6);
    expect(opening).toBeGreaterThan(1);
    expect(opening).toBeLessThan(2);
    expect(canyon(rover.x)).toBe(0);
  }
  expect(canyon(sights.embers[0][0])).toBe(0);
});

test('All three channels carry a coasting Atlas in either direction, release on Brake and never lift parked tracks', () => {
  const rover = new Rover(world, cargo([]));
  for (const vent of ventPositions) {
    for (const drive of [1, -1]) {
      rover.relocate(vent);
      for (let i = 0; i < 120; i++) rover.step(dt, coast);
      expect(rover.x).toBe(vent);
      expect(rover.airborne).toBe(false);

      const input = { ...coast, drive };
      rover.relocate(vent - drive * 245);
      for (let i = 0; i < 200 && (rover.x - vent) * drive < 0; i++) rover.step(dt, input);
      for (let i = 0; i < 40; i++) rover.step(dt, coast);
      expect((rover.x - vent) * drive).toBeGreaterThan(65);
      expect(rover.y - rover.wheels[1]).toBeGreaterThan(40);
      for (let i = 0; i < 50; i++) rover.step(dt, brake);
      expect(rover.speed).toBe(0);
      expect(rover.airborne).toBe(false);
    }
  }
});

test('A crawler set down on a slope leans with it from the first frame', () => {
  const rover = new Rover(world, cargo(surfaces.map(() => 255)));
  let steepest = 0;
  for (let x = -1800; x < 1800; x += 40) {
    rover.relocate(x);
    expect(Math.tan(rover.tilt)).toBeCloseTo((rover.wheels[2]! - rover.wheels[0]!) / 64, 6);
    steepest = Math.max(steepest, Math.abs(rover.tilt));
  }
  expect(steepest).toBeGreaterThan(0.1);
});
