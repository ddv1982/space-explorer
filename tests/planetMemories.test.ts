import { expect, test } from 'bun:test';
import { readAtlas, saveMemory, memory, logRegion, finishes, paintUnlocked } from '../src/config/atlas';
import { site, worlds } from '../src/config/discoveries';
import { isShipHullUnlocked } from '../src/config/shipHulls';
import { letterPair, nightSky } from '../src/systems/exploration/nightSky';
import { surfaces } from '../src/config/surfaces';
import { Journey } from '../src/systems/exploration/journey';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';
import { paintAvailable } from '../src/config/mastery';

test('legacy relays retain credit, new landings distinguish a visit from a recording, and wonders unlock Oriole', () => {
  logRegion(1, site.relay);
  const old = readAtlas();
  expect(old.chapters[0].recording).toBe(true);
  saveMemory(1, old.history[0] | memory.landed);
  saveMemory(2, memory.landed);
  logRegion(2, site.relay);
  expect(readAtlas().chapters[1]).toMatchObject({ visited: true, recording: false });
  for (let level = 2; level <= worlds; level++) saveMemory(level, 1);
  expect(paintAvailable(3, 0)).toBe(true);
  for (let level = 1; level < worlds; level++) logRegion(level, site.wonder);
  expect(isShipHullUnlocked('oriole')).toBe(false);
  logRegion(worlds, site.wonder);
  expect(isShipHullUnlocked('oriole')).toBe(true);
  expect(readAtlas().completed).toBe(0);
  logRegion(3, site.wildlife);
  logRegion(3, site.station);
  expect(readAtlas().chapters[2].complete).toBe(false);
  logRegion(3, site.homecoming);
  const first = readAtlas();
  expect(first.completed).toBe(1);
  expect(
    paintUnlocked(
      finishes.findIndex((p) => p.name === 'Explorer'),
      first
    )
  ).toBe(true);
  expect(
    paintUnlocked(
      finishes.findIndex((p) => p.name === 'Zenith'),
      first
    )
  ).toBe(false);
});

test('night letters pair both ways and persist separately from surveys and per-hull Ace rank', () => {
  const atlas = readAtlas();
  const prior = atlas.all.slice();
  for (const [i, world] of surfaces.entries()) {
    const level = i + 1;
    const { other, local } = letterPair(level);
    expect(local[0]).toBe(level);
    expect(other[0]).not.toBe(level);
    expect(letterPair(other[0]).other).toBe(local);
    const journey = new Journey(new Rover(world, cargo([])), 0);
    const sky = nightSky(level, atlas, journey);
    expect(sky.step(6, 12, true)).toBe(false);
    if (world.event === 'shoal' || world.event === 'gravity') {
      journey.rover.relocate(journey.heart);
      expect(sky.step(6, 0, true)).toBe(false);
      journey.rover.relocate(0);
    }
    sky.step(5, 0, true);
    sky.step(1, 0, false);
    expect(sky.step(5, 0, true)).toBe(false);
    expect(paintAvailable(6, 7, atlas)).toBe(false);
    expect(sky.step(1, 0, true)).toBe(true);
    expect(sky.step(6, 0, true)).toBe(false);
  }
  expect(paintAvailable(6, 6)).toBe(false);
  expect(paintAvailable(6, 7)).toBe(true);
  expect(readAtlas().all).toEqual(prior);
});
