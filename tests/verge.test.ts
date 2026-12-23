import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { trails } from '../src/config/trails';
import { VERGE_VARIANTS, verges } from '../src/config/verges';
import { mockPhaserModule } from './helpers/phaserMock';
import { landings, offsetTo, route, westEdge } from '../src/systems/exploration/survey';

mockPhaserModule();
const { plantVerge, verge } = await import('../src/scenes/surface/verge');
const dressed = surfaces.filter(({ event }) => verges[event]);

test('the roadside is the same on every visit and never hides a pad, a site or the wonder', () => {
  for (const world of dressed) {
    const sites = route(surfaces.indexOf(world) + 1);
    const plants = plantVerge({ world }, sites);
    expect(plants).toEqual(plantVerge({ world }, sites));
    expect(plants.length).toBeGreaterThan(20);
    const [start, end] = trails[world.event].span;
    for (const { x, d, kind } of plants) {
      for (const site of [...sites, ...landings]) expect(Math.abs(offsetTo(x, site))).toBeGreaterThanOrEqual(190);
      expect(x > start && x < end).toBe(false);
      // Everything stands on the far shoulder, behind the wheels.
      expect(d).toBeLessThanOrEqual(-50);
      expect(kind).toBeLessThan(VERGE_VARIANTS);
    }
  }
});

test('every plant on screen has its colour and its lamp, on the widest screen and across the seam', () => {
  const chain = (state: Record<string, unknown> = {}) => {
    const node: Record<string, unknown> = new Proxy(state, {
      get: (target, key: string) =>
        key in target || !key.startsWith('set')
          ? target[key]
          : (...args: unknown[]) => ((target[key.slice(3)] = args), node),
    });
    return node;
  };
  const world = dressed.find(({ event }) => event === 'embers')!;
  const bodies: Record<string, unknown>[] = [];
  const lamps: Record<string, unknown>[] = [];
  const scene = {
    textures: { exists: () => true },
    add: {
      image: (_x: number, _y: number, key: string) => {
        const node = chain();
        if (key === 'surface-verge') lamps.push(node);
        return node;
      },
    },
  };
  const world3D = {
    width: 3840,
    height: 1080,
    camera: { project: (_x: number, _y: number, _z: number, out: object) => Object.assign(out, { x: 0, y: 0, z: 20 }) },
    addBillboard: (x: number) => {
      const node = chain({ x });
      bodies.push(node);
      return node;
    },
  };
  const tops: number[] = [];
  const light = { day: 0, dusk: 0, shade: 1, flash: 0, storm: 0, time: 1, detail: true, aura: { power: 0 } };
  const reach = 1950;
  for (const middle of [westEdge + 40, 9000]) {
    bodies.length = lamps.length = 0;
    const rover = { world, x: middle, speed: 0, spec: { lift: 0 } };
    const update = verge(
      scene as never,
      world3D as never,
      rover as never,
      [],
      () => 0,
      (_x, _mesh, top) => tops.push(top)
    )!;
    update(middle, reach, 1, light as never);
    const near = bodies.filter(({ x }) => Math.abs(offsetTo(middle, (x as number) * 100)) < reach + 160);
    expect(near.length).toBeGreaterThan(8);
    for (const body of near) expect(body.Tint).not.toBeUndefined();
    const onRoad = near.filter(({ x }) => Math.abs(offsetTo(middle, (x as number) * 100)) < reach);
    expect(lamps.filter(({ Visible }) => (Visible as boolean[])[0]).length).toBeGreaterThanOrEqual(onRoad.length);
  }
  // The view is cropped to the highest thing in it, and that includes each plant.
  expect(Math.min(...tops)).toBeGreaterThan(0);
});

test('nothing stands in open water', () => {
  for (const world of surfaces)
    if (world.vehicle === 'Skimming') expect(plantVerge({ world }, []), world.event).toEqual([]);
});

test('the art of each roadside is there to load', async () => {
  for (const { event } of dressed)
    expect(await Bun.file(`public/assets/verge/${event}-painted.webp`).exists()).toBe(true);
});
