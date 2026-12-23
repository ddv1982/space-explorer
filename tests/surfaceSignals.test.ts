import { expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../src/config/surfaces';
import type { Light } from '../src/scenes/surface/light';
import { Journey } from '../src/systems/exploration/journey';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
mock.module('../src/utils/warmShader', () => ({ warmShader: () => () => false }));
const { crossings } = await import('../src/scenes/surface/crossings');
const quiet = () => {};
const parked = { drive: 0, brake: true, boost: false, lift: 0 };

// Record the actual sprite opacities without a GPU. All textures are resident.
function stop(level: number, ferry?: Journey['ferry']) {
  const lamps: number[] = [];
  function image(_x: number, _y: number, _key: string, frame: string) {
    const index = frame === 'glow' ? lamps.push(0) - 1 : -1;
    return new Proxy(
      {},
      {
        get: (_target, method, sprite) => (value: number) => {
          if (index >= 0 && method === 'setAlpha') lamps[index] = value;
          return sprite;
        },
      }
    );
  }
  const scene = {
    textures: { exists: () => true },
    scale: { width: 390 },
    add: { image, tileSprite: image, shader: image },
  } as unknown as Phaser.Scene;
  const rover = new Rover(surfaces[level - 1], cargo([]));
  const journey = new Journey(rover, 12, ferry);
  rover.relocate(journey.heart);
  const draw = crossings(scene, journey, false)!;
  function sample(ms: number, still = false) {
    while (ms > 0) {
      const dt = Math.min(ms, 10) / 1000;
      rover.step(dt, parked);
      journey.step(dt, 12, quiet);
      ms -= 10;
    }
    draw(journey.heart - 260, 600, 0.7, { time: still ? 0 : 1 } as Light, 1, false);
    expect(rover.x).toBe(journey.heart);
    expect(rover.speed).toBe(0);
    return lamps.slice();
  }
  return { journey, rover, sample };
}

test('Bastion answers half a cycle later only with Lark safe and holds both windows in Still', () => {
  const { sample, journey } = stop(6, 'safe');
  const first = sample(450);
  expect(first[0]).toBeGreaterThan(0.6);
  expect(first[2]).toBe(0);
  expect(sample(980)[0]).toBeGreaterThan(0.94);
  const reply = sample(760);
  expect(reply[0]).toBeLessThan(0.2);
  expect(reply[2]).toBeGreaterThan(0.99);
  expect(sample(980)[2]).toBeGreaterThan(0.99);
  expect(sample(10, true).every((value) => value > 0.99)).toBe(true);
  expect(sample(1750, true).every((value) => value > 0.99)).toBe(true);
  expect(journey.stepsDone).toBe(0);
});

test('missing holds one warm pane, while an unknown or Atlas visit repeats the near rhythm alone', () => {
  const missing = stop(6, 'missing');
  expect(missing.sample(2600)[0]).toBeGreaterThan(0.99);
  expect(missing.sample(1800)[1]).toBe(0);
  expect(missing.sample(20, true)[1]).toBe(0);
  for (const ferry of ['searching', undefined] as const) {
    const { sample } = stop(6, ferry);
    const rest = sample(2600);
    expect(rest).toHaveLength(2);
    expect(rest[0]).toBeLessThan(0.2);
    expect(sample(1330)[0]).toBeGreaterThan(0.99);
  }
});

test('the amber crystal rings three times before settling. Listen remains optional and available', () => {
  const { journey, rover, sample } = stop(1);
  journey.advance(quiet);
  expect(sample(350)[0]).toBeGreaterThan(0.99);
  expect(sample(1200)[0]).toBeGreaterThan(0.99);
  expect(sample(1200)[0]).toBeGreaterThan(0.99);
  expect(sample(3300)[0]).toBeLessThan(0.2);
  expect(journey.canListen).toBe(true);
  expect(journey.completed).toBe(false);
  rover.speed = -50;
  journey.step(0.05, 12, quiet);
  expect(journey.lampMs).toBe(0);
  expect(journey.atLamp).toBe(false);
  rover.speed = 0;
  expect(sample(350)[0]).toBeGreaterThan(0.9);
});

test('coast and sweep uncover the rails on either approach without changing the dune profile', () => {
  for (const side of [-1, 1]) {
    const rover = new Rover(surfaces[5], cargo([]));
    const journey = new Journey(rover);
    rover.relocate(journey.heart + 310 * side);
    rover.speed = -120 * side;
    rover.step(0.1, { ...parked, brake: false });
    expect(rover.wonder.response).toBeGreaterThan(0);
    expect(journey.atLamp).toBe(false);
    const before = rover.surface(rover.x);
    const revealed = rover.wonder.response;
    journey.advance(quiet);
    expect(rover.surface(rover.x)).toBe(before);
    rover.step(0.1, { ...parked, drive: -side, brake: false });
    expect(rover.wonder.response).toBeGreaterThan(revealed);
    expect(rover.wonder.response).toBeLessThan(1);
    rover.relocate(journey.heart);
    for (let frame = 0; frame < 24; frame++) {
      rover.step(0.1, parked);
      journey.step(0.1, 12, quiet);
    }
    expect(rover.wonder.chime).toBe(1);
  }
});

test('a late mirror sweep cannot miss the reply when the next tick is already out of range', () => {
  for (const side of [-1, 1]) {
    const rover = new Rover(surfaces[8], cargo([]));
    const journey = new Journey(rover);
    rover.relocate(journey.heart - side * 430);
    journey.step(0.5, 12, quiet);
    expect(journey.stepsDone).toBe(1);
    expect(journey.reply).toBe(0);
    rover.relocate(journey.heart + side * 151);
    journey.advance(quiet);
    rover.relocate(journey.heart + side * 170);
    journey.step(0.1, 12, quiet);
    expect(journey.reply).toBeGreaterThan(0.09);
    const atPause = journey.reply;
    journey.step(0, 12, quiet);
    expect(journey.reply).toBe(atPause);
    expect(Math.sign(journey.goal - journey.heart)).toBe(side);
    rover.relocate(0);
    journey.step(0.1, 12, quiet);
    expect(journey.reply).toBe(0);
    rover.relocate(journey.heart);
    rover.speed = -240 * side;
    journey.step(0.1, 12, quiet);
    expect(journey.reply).toBe(0);
    rover.speed = 0;
    journey.step(0.1, 12, quiet);
    expect(journey.reply).toBeGreaterThan(0);
  }
});
