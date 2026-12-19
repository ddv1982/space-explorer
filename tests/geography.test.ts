import { expect, test } from 'bun:test';
import { trails } from '../src/config/trails';
import { surfaces } from '../src/config/surfaces';
import { plateCentres, plateLift, plateLock } from '../src/systems/exploration/geography/clock';
import { Rover } from '../src/systems/exploration/rover';
import { cargo, extent, westEdge } from '../src/systems/exploration/survey';
import { terrain, counterweights, petalTilt, platformWeight } from '../src/systems/exploration/terrain';

const [, ice, kiln, works] = surfaces;

test('the pressure ridge, causeway and three tiers are on the physical road', () => {
  expect(terrain(ice, 7265) - terrain(ice, 8000)).toBeGreaterThan(155);
  expect(terrain(kiln, 700) - terrain(kiln, 2840)).toBeGreaterThan(330);
  let lower = terrain(works, 983);
  for (const x of [1650, 2380, 3325]) {
    const next = terrain(works, x);
    expect(next - lower).toBeGreaterThan(70);
    lower = next;
  }
});

test('loaded grades stay bounded and both directions can climb from rest at the steepest points', () => {
  for (const world of [ice, kiln, works]) {
    const rover = new Rover(world, cargo([]));
    const road = (x: number) => rover.surface(x);
    expect((road(extent) - road(extent - 0.01)) / 0.01).toBeCloseTo((road(westEdge + 0.01) - road(westEdge)) / 0.01, 3);
    for (const balance of world === works ? [-1, 1] : [0]) {
      for (const drive of [-1, 1]) {
        rover.wonder.balance = balance;
        rover.wonder.compression = 1;
        let grade = 0,
          at = 0;
        for (let x = westEdge; x < extent; x++) {
          const slope = drive * (road(x + 1) - road(x));
          if (slope > grade) {
            grade = slope;
            at = x;
          }
        }
        expect(grade).toBeLessThan(world === works ? 1 : world === ice ? 0.55 : 1.12);
        rover.relocate(at);
        for (let i = 0; i < 120; i++) rover.step(1 / 60, { drive, boost: false, brake: false, lift: 0 });
        expect((rover.x - at) * drive).toBeGreaterThan(160);
      }
    }
  }
});

test('the leading axle has at least 1.5 full boost stops on locked plates on either approach', () => {
  const kit = cargo(surfaces.map(() => ~0));
  kit.Cryonite = kit.Titanium = 0;
  const rover = new Rover(works, kit);
  // Even an instantaneous switch from a maximum downhill boost to stock brakes.
  const fastest = rover.cruiseSpeed * (1.52 + kit.Solarite * 0.06 + 0.19);
  const bound = fastest ** 2 / (2 * rover.spec.acceleration * 2.8);
  expect(bound).toBeLessThan(36);
  for (const drive of [-1, 1]) {
    for (const centre of plateCentres) {
      const start = centre - drive * (85 + rover.axles[2] + 1.5 * bound);
      expect(plateLift(centre, centre - drive * 400)).toBe(80);
      expect(plateLift(centre, start)).toBe(0);
      expect(plateLock(centre, start)).toBe(1);
      rover.relocate(start);
      rover.speed = fastest * drive;
      for (let i = 0; i < 30; i++) rover.step(1 / 120, { drive, boost: false, brake: true, lift: 0 });
      expect(rover.speed).toBe(0);
      expect(Math.abs(rover.x - start)).toBeLessThanOrEqual(bound);
      // Cross, reverse on the plate and recall. All wheels stay on seated rail.
      for (const heading of [drive, -drive]) {
        for (let i = 0; i < 44; i++) {
          rover.step(1 / 60, { drive: heading, boost: true, brake: false, lift: 0 });
          for (const [j, offset] of rover.axles.entries()) {
            const x = rover.x + offset;
            expect(rover.wheels[j]).toBeCloseTo(rover.surface(x), 6);
            for (const plate of plateCentres) if (Math.abs(x - plate) <= 85) expect(plateLift(plate, rover.x)).toBe(0);
          }
        }
      }
      rover.relocate(centre);
      expect(plateLift(centre, rover.x)).toBe(0);
      expect(rover.wheels[1]).toBe(rover.surface(centre));
    }
  }
});

test('the terrain fits each render range, including the moving surface outside the landing apron', () => {
  for (const world of surfaces) {
    const {
      range: [down, up],
      shelves,
    } = trails[world.event];
    const tide = world.event === 'suns' ? 68 : 0;
    const wave = world.event === 'beacon' ? 98 : world.event === 'leviathan' ? 68 : tide;
    let min = Infinity,
      max = -Infinity,
      slope = 0,
      previous = terrain(world, westEdge);
    for (let x = westEdge; x <= extent; x++) {
      const y = terrain(world, x);
      min = Math.min(min, y);
      max = Math.max(max, y);
      slope = Math.max(slope, Math.abs(y - previous));
      previous = y;
    }
    expect(min - tide, world.event).toBeGreaterThan(-down);
    // Mira's moving wave is confined to the channel beyond the static shelf.
    if (world.event === 'leviathan') {
      expect(max).toBeLessThan(up);
      max = 0;
      for (let x = shelves[0][3]; x < extent; x++) max = Math.max(max, terrain(world, x));
    }
    expect(max + wave, world.event).toBeLessThan(up);
    expect(slope, world.event).toBeLessThan(1.25);
  }
});

const coast = { drive: 0, boost: false, brake: false, lift: 0 };
const brake = { ...coast, brake: true };

test('coasting at Bastion carries the crest away, lowering the street without shifting its foundations', () => {
  const rover = new Rover(surfaces[5], cargo([]));
  for (const drive of [-1, 1]) {
    rover.relocate(rover.wonder.centre - drive * 300);
    for (let i = 0; i < 120; i++) rover.step(1 / 60, { ...coast, drive });
    const { x } = rover;
    const crest = rover.surface(x),
      start = rover.wonder.wave[0];
    for (let i = 0; i < 180; i++) rover.step(1 / 60, coast);
    expect((rover.wonder.wave[0] - start) * drive).toBeGreaterThan(30);
    expect(crest - rover.surface(x)).toBeGreaterThan(16);
    expect(rover.wheels[1]).toBeCloseTo(rover.surface(rover.x), 6);
    expect(rover.surface(rover.landing)).toBe(terrain(rover.world, rover.landing));
  }
});

test('the Umbral arcade opens the suspension at cruise and releases it on braking', () => {
  for (const drive of [-1, 1]) {
    const rover = new Rover(surfaces[7], cargo([]));
    rover.relocate(rover.wonder.centre - drive * 400);
    let lift = 0;
    for (let i = 0; i < 180; i++) {
      rover.step(1 / 60, { ...coast, drive });
      lift = Math.max(lift, rover.y - rover.wheels[1]);
    }
    expect(lift).toBeGreaterThan(12);
    for (let i = 0; i < 120; i++) rover.step(1 / 60, brake);
    expect(rover.airborne).toBe(false);
  }
});

test('Omega holds a coast mid-vault in both directions. Brake restores gravity and a parked driver stays parked', () => {
  for (const drive of [-1, 1]) {
    const rover = new Rover(surfaces[9], cargo([]));
    rover.relocate(rover.wonder.centre - drive * 570);
    for (let i = 0; i < 90; i++) rover.step(1 / 60, { ...coast, drive });
    for (let i = 0; i < 210; i++) rover.step(1 / 60, coast);
    expect(rover.turn).toBeCloseTo(0.5, 2);
    expect(rover.y).toBeCloseTo(170, 1);
    expect(rover.speed).toBe(0);
    for (let i = 0; i < 120; i++) rover.step(1 / 60, brake);
    for (let i = 0; i < 120; i++) rover.step(1 / 60, coast);
    expect(rover.airborne).toBe(false);
    expect(rover.turn).toBe(1);
  }
});

test('all three articulated Hive leaves follow the sun with their riders, even after a manual clock change', () => {
  const rover = new Rover(surfaces[8], cargo([]));
  for (const offset of counterweights) {
    const x = rover.wonder.centre + offset;
    rover.relocate(x);
    for (const hour of [6, 18]) {
      for (let i = 0; i < 120; i++) rover.step(1 / 60, brake, 0, hour);
      const tilt = petalTilt(rover.wonder);
      expect(Math.sign(tilt)).toBe(Math.sign(hour - 12));
      for (let dx = -255; dx <= 255; dx += 15) {
        const height = (rover.platform(x) + dx * tilt) * platformWeight(dx);
        expect(rover.platform(x + dx)).toBeCloseTo(height, 6);
      }
      for (const [j, dx] of rover.axles.entries()) expect(rover.wheels[j]).toBeCloseTo(rover.surface(x + dx), 6);
    }
  }
});
