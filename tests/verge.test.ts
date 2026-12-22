import { expect, test } from 'bun:test';
import { gates } from '../src/config/gates';
import { surfaces } from '../src/config/surfaces';
import { trails } from '../src/config/trails';
import { verges } from '../src/config/verges';
import { mockPhaserModule } from './helpers/phaserMock';
import { landings, offsetTo, regionAt, route, westEdge } from '../src/systems/exploration/survey';
import { terrain } from '../src/systems/exploration/terrain';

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
      // Everything stands on the far shoulder, behind the wheels. The buried frames of the sheet stay unused.
      expect(d).toBeLessThanOrEqual(-50);
      expect(kind).toBeLessThan(3);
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
  const light = { day: 0, dusk: 0, shade: 1, flash: 0, storm: 0, time: 1, detail: true };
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

test('each great gate stands on level ground, clear of everything there is to do', () => {
  for (const world of surfaces) {
    const gate = gates[world.event];
    if (!gate) continue;
    const near = [...route(surfaces.indexOf(world) + 1), ...landings];
    for (const site of near) expect(Math.abs(offsetTo(gate.x, site)), world.event).toBeGreaterThan(480);
    const [start, end] = trails[world.event].span;
    expect(gate.x > start - 480 && gate.x < end + 480).toBe(false);
    // One region's painting stands behind the whole structure.
    expect(regionAt(gate.x - 480)).toBe(regionAt(gate.x + 480));
    const heights = Array.from({ length: 21 }, (_, i) => terrain(world, gate.x - 300 + i * 30));
    expect(Math.max(...heights) - Math.min(...heights), world.event).toBeLessThan(80);
  }
});

test('the art of each roadside and gate is there to load', async () => {
  for (const { event } of surfaces) {
    if (verges[event]) expect(await Bun.file(`public/assets/verge/${event}.webp`).exists()).toBe(true);
    const gate = gates[event];
    if (gate) expect(await Bun.file(`public/assets/gates/${event}-painted.webp`).exists()).toBe(true);
    if (gate?.parts) expect(await Bun.file(`public/assets/gates/${event}-parts-painted.webp`).exists()).toBe(true);
  }
});
