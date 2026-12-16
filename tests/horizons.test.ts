import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { charted, chartRegion, circuit, homecoming, wildlife, wonder } from '../src/config/horizons';
import { logRegion, regionalMask, paintUnlocked, atlas, finishes } from '../src/config/atlas';
import { Rover } from '../src/systems/exploration/rover';
import { Journey, forks } from '../src/systems/exploration/journey';
import { cargo, extent, westEdge, landings, circumference, offsetTo } from '../src/systems/exploration/survey';
import { terrain } from '../src/systems/exploration/terrain';
import { claim } from '../src/systems/exploration/rewards';
import { normalizePersistedPlayerState, getAvailableCredits } from '../src/systems/PlayerState';

const quiet = () => {};
test('the world closes in both directions from every landing with no momentum loss', () => {
  for (const [i, world] of surfaces.entries()) {
    expect(terrain(world, extent)).toBe(terrain(world, westEdge));
    expect(terrain(world, extent - 12)).toBeCloseTo(terrain(world, westEdge - 12), 7);
    for (const drive of [-1, 1]) {
      const rover = new Rover(world, cargo([]), landings[i % 3]);
      const route = new Journey(rover);
      const input = { drive, brake: false, boost: true, lift: 0 };
      let crossings = 0;
      for (let n = 0; n < 1450 && !route.lapped; n++) {
        const before = rover.x;
        rover.step(0.1, input);
        if (Math.abs(before - rover.x) > circumference / 2) {
          expect(Math.sign(rover.speed)).toBe(drive);
          expect(Math.abs(offsetTo(before, rover.x))).toBeLessThan(30);
          crossings++;
        }
        route.step(0.1, 12, quiet);
      }
      expect(crossings).toBe(1);
      expect(route.lapped && route.canBoard).toBe(true);
    }
  }
});
test('backtracking and taking a hidden pass do not earn a circuit', () => {
  const rover = new Rover(surfaces[0], cargo([]));
  const route = new Journey(rover);
  const drive = (direction: number, n: number) => {
    for (let i = 0; i < n; i++) {
      rover.step(0.1, { drive: direction, brake: false, boost: true, lift: 0 });
      route.step(0.1, 12, quiet);
    }
  };
  drive(1, 490);
  drive(-1, 500);
  expect(route.canBoard).toBe(true);
  expect(route.lapped).toBe(false);
  drive(1, 400);
  route.shortcut();
  rover.relocate(15100);
  drive(1, 245);
  expect(route.lapped).toBe(false);
  drive(1, 945);
  expect(route.lapped).toBe(true);
});
test('all trails can be solved from either end with starter vehicles and manual time', () => {
  for (const world of surfaces)
    for (const drive of [1, -1]) {
      const rover = new Rover(world, cargo([]));
      rover.relocate(forks[drive === 1 ? 0 : 1]);
      const route = new Journey(rover);
      route.enter();
      const notes: number[] = [];
      const hour = world.event === 'windows' || world.event === 'suns' ? 18 : world.event === 'dawn' ? 6 : 12;
      let rewards = 0;
      for (let i = 0; i < 800; i++) {
        const stop = ['shoal', 'clock', 'beacon', 'suns'].includes(world.event) && Math.abs(rover.x - 3650) < 180;
        rover.step(0.05, {
          drive: stop ? 0 : drive,
          brake: stop,
          boost: ['gravity', 'embers'].includes(world.event),
          lift: world.event === 'garden' ? -1 : 1,
        });
        if (route.step(0.05, hour, (n) => notes.push(n)) === 'wonder') rewards++;
        if (rewards && i > 450) break;
      }
      expect(rewards, world.event).toBe(1);
      if (world.event === 'choir') expect(notes).toEqual(drive === 1 ? [0, 1, 2] : [2, 1, 0]);
    }
});
test('legacy landings, new Atlas entries and campaign claims remain independent after reload', () => {
  expect(charted(1, 0)).toBe(1);
  expect(charted(1, 32)).toBe(3);
  expect(charted(1, 64)).toBe(5);
  chartRegion(1, 2);
  chartRegion(1, 1);
  expect(charted(1, 0)).toBe(7);
  expect(
    paintUnlocked(
      finishes.findIndex((p) => p.name === 'Horizon'),
      atlas()
    )
  ).toBe(true);
  let state = normalizePersistedPlayerState(null);
  const credits = getAvailableCredits(state);
  for (const index of [wonder, circuit, wildlife, homecoming, 6, 0, 1, 2, 3, 4, 5]) {
    logRegion(1, index);
    const reward = claim(state, index)!;
    state = normalizePersistedPlayerState(JSON.parse(JSON.stringify({ ...state, ...reward })));
    expect(claim(state, index)).toBeUndefined();
  }
  expect(regionalMask(1)).toBe(2047);
  expect(state.score).toBe(3350);
  expect(getAvailableCredits(state)).toBe(credits + 200);
});
