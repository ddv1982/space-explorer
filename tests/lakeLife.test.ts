import { expect, test } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../src/config/surfaces';
import { lakeLife } from '../src/scenes/surface/lakeLife';
import type { Light } from '../src/scenes/surface/light';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';

/** The lake behind a flat stretch of road, with everything that is visible in it by name. */
function lake() {
  const things: { key: string; visible: boolean; x: number; y: number }[] = [];
  const scale = { width: 1280, height: 720 };
  const scene = {
    scale,
    textures: { exists: () => true },
    add: {
      image(x: number, y: number, key: string) {
        const thing = { key, visible: true, x, y };
        things.push(thing);
        const self: unknown = new Proxy(thing, {
          get(_, name: string) {
            if (name in thing) return thing[name as keyof typeof thing];
            return (...args: never[]) => {
              if (name === 'setVisible') thing.visible = args[0];
              if (name === 'setTexture') thing.key = args[0];
              if (name === 'setPosition') [thing.x, thing.y] = args;
              return self;
            };
          },
        });
        return self;
      },
    },
  } as unknown as Phaser.Scene;
  const rover = new Rover(surfaces[0], cargo([]), 7600);
  rover.surface = () => 0;
  const draw = lakeLife(scene, rover, () => 0.5);
  const aura = { busy: false };
  let time = 0;
  /** Play some seconds and count the frames in which each kind was in view. */
  function play(seconds: number, speed: number, { open = true, still = false, frozen = false } = {}) {
    const seen = { char: 0, seal: 0 };
    rover.speed = speed;
    for (let i = 0; i < seconds * 30; i++) {
      if (!still && !frozen) time += 1 / 30;
      if (!frozen) rover.x += speed / 30;
      aura.busy = false;
      draw(
        rover.x - 0.39 * scale.width,
        (560 / 720) * scale.height,
        1,
        { time: still ? 0 : time, day: 1, dusk: 0, view: [0.8, 0.875, 0.1, 0.06], aura } as unknown as Light,
        open
      );
      for (const { key, visible, x, y } of things) {
        if (!visible) continue;
        expect(Number.isFinite(x + y)).toBe(true);
        if (key.includes('char')) seen.char++;
        if (key.includes('seal')) seen.seal++;
      }
    }
    return seen;
  }
  /** One frame in which no time passes. */
  const look = () => play(1 / 30, rover.speed, { frozen: true });
  return { play, look, aura, rover, scale, things };
}

test('char leap along with a passing machine, and rest in between', () => {
  const { play } = lake();
  expect(play(15, 145)).toEqual({ char: 0, seal: 0 });
  expect(play(8, 145).char).toBeGreaterThan(60);
  expect(play(40, 145).char).toBe(0);
});

test('a seal comes to look at a pilot who stops, and dives when the machine moves', () => {
  const { play, aura } = lake();
  // It is not there yet when the machine stops.
  expect(play(19, 0).seal).toBe(0);
  expect(play(4, 0).seal).toBeGreaterThan(30);
  expect(aura.busy).toBe(true);
  play(1, 145);
  expect(play(3, 145).seal).toBe(0);
});

test('nothing stirs in Still, or while something bigger has the picture', () => {
  const { play } = lake();
  expect(play(60, 0, { still: true })).toEqual({ char: 0, seal: 0 });
  expect(play(60, 145, { open: false })).toEqual({ char: 0, seal: 0 });
  expect(play(30, 0, { open: false })).toEqual({ char: 0, seal: 0 });
});

test('leaping char let go of the picture when the lake goes out of view', () => {
  for (const leave of ['roof', 'far', 'still'] as const) {
    const { play, aura, rover, things } = lake();
    play(17.5, 145);
    expect(aura.busy).toBe(true);
    if (leave === 'far') rover.x += 3000;
    play(leave === 'far' ? 0.04 : 0.6, 145, { open: leave !== 'roof', still: leave === 'still' });
    expect(aura.busy).toBe(false);
    expect(things.some(({ visible }) => visible)).toBe(false);
    // They do not go on where they left off.
    expect(play(5, 145).char).toBe(0);
  }
});

test('the seal and its rings keep their place when the window changes', () => {
  const { play, look, scale, things } = lake();
  play(23, 0);
  const spots = () => things.filter(({ visible }) => visible).map(({ x, y }) => [x / scale.width, y / scale.height]);
  const before = spots();
  expect(before.length).toBeGreaterThan(2);
  Object.assign(scale, { width: 1920, height: 1080 });
  look();
  const after = spots();
  expect(after.length).toBe(before.length);
  after.forEach(([x, y], i) => {
    expect(x).toBeCloseTo(before[i][0], 3);
    expect(y).toBeCloseTo(before[i][1], 1);
  });
});

test('turning a phone leaves the seal where it is', () => {
  const { play, look, aura, scale } = lake();
  Object.assign(scale, { width: 844, height: 390 });
  play(23, 0);
  expect(aura.busy).toBe(true);
  Object.assign(scale, { width: 390, height: 844 });
  expect(look().seal).toBeGreaterThan(0);
  expect(play(2, 0).seal).toBeGreaterThan(60);
});
