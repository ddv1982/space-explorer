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
  const scene = {
    scale: { width: 1280, height: 720 },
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
  function play(seconds: number, speed: number, { open = true, still = false } = {}) {
    const seen = { char: 0, seal: 0 };
    rover.speed = speed;
    for (let i = 0; i < seconds * 30; i++) {
      if (!still) time += 1 / 30;
      rover.x += speed / 30;
      aura.busy = false;
      draw(
        rover.x - 500,
        560,
        1,
        { time, day: 1, dusk: 0, view: [0.8, 0.875, 0.1, 0.06], aura } as unknown as Light,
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
  return { play, aura };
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
