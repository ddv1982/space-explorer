import { mock } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../../src/config/surfaces';
import type { Light } from '../../src/scenes/surface/light';
import type { Wonder } from '../../src/scenes/surface/wonders/wonder';
import { Rover } from '../../src/systems/exploration/rover';
import { cargo } from '../../src/systems/exploration/survey';
import { type Appearance, Visitor } from '../../src/systems/exploration/visitor';

mock.module('phaser', () => ({
  default: {
    BlendModes: { ADD: 1 },
    Display: { Color: { IntegerToRGB: () => ({ r: 1, g: 1, b: 1 }) } },
    Math: {
      Clamp: (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)),
      SmoothStep: (x: number, a: number, b: number) => {
        const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
      },
    },
  },
}));

const copy = (value: number[] | number) => (Array.isArray(value) ? [...value] : value);

/** One wonder on a screen of any size, posed at any moment, with the numbers its shader gets. */
export function wonderStage(
  { tempo, view: make }: Pick<Wonder, 'tempo' | 'view'>,
  level: number,
  width = 1280,
  height = 720
) {
  const uniforms: Record<string, number[] | number> = {};
  // Every shader by itself, in the order in which they were made.
  const layers: { visible: boolean; depth: number; uniforms: Record<string, number[] | number> }[] = [];
  let place = NaN,
    placeY = NaN,
    wide = NaN,
    count = 0;
  const seen: boolean[] = [];
  const thing = (record: boolean) => {
    const mine = record ? 0 : ++count;
    const layer = { visible: true, depth: 0, uniforms: {} as Record<string, number[] | number> };
    if (record) layers.push(layer);
    const self: Record<string, unknown> = new Proxy(
      {},
      {
        get(_, name) {
          if (name === 'visible') return seen[mine];
          return (...args: unknown[]) => {
            // The last picture that was made is the outermost puff of dust.
            if (mine === count && name === 'setPosition') [place, placeY] = args as number[];
            if (mine === count && name === 'setDisplaySize') wide = args[0] as number;
            if (!record && name === 'setVisible') seen[mine] = args[0] as boolean;
            if (record && name === 'setVisible') layer.visible = args[0] as boolean;
            if (record && name === 'setDepth') layer.depth = args[0] as number;
            if (record && name === 'setUniform') {
              const value = args[1] as number[] | number;
              uniforms[args[0] as string] = copy(value);
              // A shader keeps the array that it gets, not what was in it.
              layer.uniforms[args[0] as string] = value;
            }
            return self;
          };
        },
      }
    );
    return self;
  };
  const scene = {
    scale: { width, height },
    textures: { exists: () => true },
    add: { shader: () => thing(true), image: () => thing(false) },
  } as unknown as Phaser.Scene;
  const visitor = new Visitor(level, tempo);
  const rover = new Rover(surfaces[level - 1], cargo([]));
  rover.relocate(1500);
  const view = make(scene, rover, visitor);
  /** The part of the painting in view, how much of each painting, how near the camera is, and how low the road lies. */
  const sight = { view: [0.8, 0.875, 0.1, 0.06], share: [1, 0, 0], zoom: 1, floor: 0.7 };
  const light = (time: number, hour: number) =>
    ({
      aura: { x: 0, power: 0, hush: 0, gaze: false, busy: false },
      view: sight.view,
      time,
      hour,
      day: 0,
      weight: (i: number) => sight.share[i],
      awaken() {},
    }) as unknown as Light;
  view.draw(900, height * 0.7, 1, light(1, 19), false);
  return {
    visitor,
    rover,
    sight,
    resize(w: number, h: number) {
      width = w;
      height = h;
      Object.assign(scene.scale, { width: w, height: h });
    },
    /** The numbers of its shader in a picture of your own. */
    scenery(left: number, base: number, z: number, time: number, deep = false) {
      const sky = light(time, 19);
      view.shine(left, z, sky);
      view.draw(left, base, z, sky, deep);
      return { ...uniforms } as Record<string, number[]>;
    },
    /** Where the last loose picture hangs during the meeting. */
    loose(age: number) {
      visitor.pose('descent', age);
      const sky = light(100 + age, 19);
      place = NaN;
      view.shine(rover.x - 500, 1, sky);
      view.draw(rover.x - 500, height * 0.7, 1, sky, false);
      return seen[count] ? place : NaN;
    },
    show(kind: Appearance | undefined, age: number, time: number, hour = 19, at = 0.42, presence = 1) {
      if (kind) visitor.pose(kind, age);
      else visitor.kind = undefined;
      visitor.presence = presence;
      const sky = light(time, hour);
      const left = rover.x - (at * width) / sight.zoom;
      view.shine(left, sight.zoom, sky);
      view.draw(left, height * sight.floor, sight.zoom, sky, false);
      return {
        visible: layers.some((layer) => layer.visible),
        layers: layers.map((layer) => ({
          ...layer,
          uniforms: Object.fromEntries(
            Object.entries(layer.uniforms).map(([name, value]) => [name, copy(value)])
          ) as Record<string, number[]>,
        })),
        glows: seen.some(Boolean),
        spot: [place, placeY, wide],
        aura: sky.aura,
        uniforms: { ...uniforms } as Record<string, number[]>,
      };
    },
  };
}
