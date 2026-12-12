import { expect, test } from 'bun:test';
import { EXPEDITION, FLYBY_SECONDS, surveyBit } from '../src/config/expedition';
import { createSectorRoute } from '../src/systems/flight/sectorRoute';

test('a flyby keeps its patrol schedule even when steering away from the discovery', () => {
  const route = createSectorRoute(1, 0, () => 0.5);
  const site = EXPEDITION[0].sites[1];
  route.layout(800, 600, site.start, false);
  const x = route.landmarks[1].x;
  route.advance(100, 1, 0);
  route.layout(800, 600, site.start, false);
  expect(route.landmarks[1].x).toBeLessThan(x);
  expect(route.flybyAt(site.start - 0.01)).toBeUndefined();
  expect(route.flybyAt(site.start)).toBe(site);
  expect(route.flybyAt(site.start + FLYBY_SECONDS)).toBeUndefined();
});

test('only a live ship in range charts a site, once across a checkpoint reload', () => {
  const route = createSectorRoute(2, surveyBit(1, 0), () => 0.5);
  const seconds = EXPEDITION[1].sites[0].start;
  route.layout(800, 600, seconds, false);
  const player = { x: 600, y: 228, isAlive: true };
  expect(route.discover({ ...player, isAlive: false })).toBeUndefined();
  expect(route.discover({ ...player, x: 400 })).toBeUndefined();
  const surveys = surveyBit(1, 0) | surveyBit(2, 0);
  expect(route.discover(player)).toMatchObject({ surveys, points: 250 });
  expect(route.discover(player)).toBeUndefined();
  const restored = createSectorRoute(2, surveys, () => 0.5);
  restored.layout(800, 600, seconds, false);
  expect(restored.discover(player)).toBeUndefined();
});
