import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { crystalRise } from '../src/systems/exploration/geography/choir';
import { Journey } from '../src/systems/exploration/journey';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';

const stop = { drive: 0, brake: true, boost: false, lift: 0 };

test('Vesper rises in three shelves. Passing stones lift in pitch order and settle on braking', () => {
  const rover = new Rover(surfaces[6], cargo([]));
  const journey = new Journey(rover);
  const shelves = [1310, 1800, 2440, 3100].map((x) => rover.surface(x));
  for (let i = 1; i < shelves.length; i++) expect(shelves[i] - shelves[i - 1]).toBeGreaterThan(50);
  for (const drive of [-1, 1]) {
    let previous = 0;
    for (const i of [0, 2, 1]) {
      const x = journey.stepX(i);
      rover.relocate(x - drive * 315);
      expect(crystalRise(journey, i)).toBe(0);
      const input = { ...stop, brake: false, drive };
      for (let n = 0; n < 180 && drive * (x - rover.x) > 0; n++) rover.step(1 / 60, input);
      const height = crystalRise(journey, i);
      expect(height - previous).toBeGreaterThan(32);
      previous = height;
      for (let n = 0; n < 120; n++) rover.step(1 / 60, stop);
      expect(crystalRise(journey, i)).toBeLessThan(1);
      rover.relocate(x);
      expect(crystalRise(journey, i)).toBe(0);
    }
  }
});

test('Hive tips both outer collector leaves with the clock while keeping the centre on the deck', () => {
  const rover = new Rover(surfaces[8], cargo([]));
  const x = rover.wonder.centre;
  rover.relocate(x);
  for (const hour of [6, 18]) {
    for (let n = 0; n < 180; n++) rover.step(1 / 60, stop, 0, hour);
    // Measure both exposed tips. Each of the three faces also tilts about
    // its own hinge, even when the centre of that face stays level.
    const difference = rover.platform(x + 680) - rover.platform(x - 680);
    expect(difference * Math.sign(hour - 12)).toBeGreaterThan(45);
    for (const centre of [x - 600, x, x + 600]) {
      const tilt = rover.platform(centre + 80) - rover.platform(centre - 80);
      expect(tilt * Math.sign(hour - 12)).toBeGreaterThan(17);
    }
    expect(rover.wheels[1]).toBeCloseTo(rover.surface(x));
    expect(rover.airborne).toBe(false);
  }
  rover.relocate(0);
  expect(rover.platform(x)).toBe(0);
});

test('Solenne descends from the lighthouse then climbs clear of the valley in either direction', () => {
  const rover = new Rover(surfaces[13], cargo([]));
  const floor = rover.surface(rover.wonder.centre);
  expect(rover.surface(1450) - floor).toBeGreaterThan(200);
  expect(rover.surface(5170) - floor).toBeGreaterThan(200);
});
