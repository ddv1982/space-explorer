import { expect, test } from 'bun:test';
import { gates } from '../src/config/gates';
import { surfaces } from '../src/config/surfaces';
import { trails } from '../src/config/trails';
import { verges } from '../src/config/verges';
import { mockPhaserModule } from './helpers/phaserMock';
import { landings, offsetTo, regionAt, route } from '../src/systems/exploration/survey';
import { terrain } from '../src/systems/exploration/terrain';

mockPhaserModule();
const { plantVerge } = await import('../src/scenes/surface/verge');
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
    if (gate) expect(await Bun.file(`public/assets/gates/${event}.webp`).exists()).toBe(true);
    if (gate?.parts) expect(await Bun.file(`public/assets/gates/${event}-parts.webp`).exists()).toBe(true);
  }
});
