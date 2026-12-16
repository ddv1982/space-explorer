import { expect, test } from 'bun:test';
import { readAtlas, saveMemory, memory, logRegion, finishes, paintUnlocked } from '../src/config/atlas';
import { site, worlds } from '../src/config/discoveries';
import { isShipHullUnlocked } from '../src/config/shipHulls';
import { paintAvailable } from '../src/config/mastery';

test('legacy relays retain credit, new landings distinguish a visit from a recording, and side trails unlock Oriole', () => {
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
