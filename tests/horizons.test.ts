import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { site, flags, allDiscoveries } from '../src/config/discoveries';
import { charted, chartRegion, logRegion, readAtlas, paintUnlocked, finishes } from '../src/config/atlas';
import { guidance } from '../src/systems/exploration/guidance';
import { fieldTrip } from '../src/systems/exploration/fieldTrip';
import { route } from '../src/systems/exploration/survey';
import { Rover } from '../src/systems/exploration/rover';
import { Journey } from '../src/systems/exploration/journey';
import { cargo, extent, westEdge, landings, circumference, offsetTo } from '../src/systems/exploration/survey';
import { terrain } from '../src/systems/exploration/terrain';
import { claim } from '../src/systems/exploration/rewards';
import { normalizePersistedPlayerState, getAvailableCredits } from '../src/systems/PlayerState';

const quiet = () => {};
test('the world closes in both directions from every landing with no momentum loss', () => {
  for (const world of surfaces)
    for (const pad of landings) {
      expect(terrain(world, extent)).toBe(terrain(world, westEdge));
      expect(terrain(world, extent - 12)).toBeCloseTo(terrain(world, westEdge - 12), 7);
      for (const drive of [-1, 1]) {
        const rover = new Rover(world, cargo([]), pad);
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
test('side trails require deliberate input and work from either entrance with starter equipment', () => {
  for (const world of surfaces)
    for (const edge of [0, 1]) {
      const rover = new Rover(world, cargo([]));
      const journey = new Journey(rover);
      const drive = edge ? -1 : 1;
      for (const boost of [false, true]) {
        rover.relocate(journey.plan.forks[edge]);
        journey.enter();
        for (let i = 0; i < 1000 && journey.onTrail; i++) {
          rover.step(0.05, { drive, boost, lift: 0, brake: false });
          journey.step(0.05, 12, quiet);
        }
        expect(journey.completed, world.event).toBe(false);
      }
      rover.relocate(journey.plan.forks[edge]);
      journey.enter();
      const notes: number[] = [];
      const ring = (n: number) => notes.push(n);
      for (const [, action] of journey.plan.steps) {
        rover.relocate(journey.goal);
        const hour = action === 'dusk' ? 18 : action === 'dawn' ? 6 : 12;
        if (action === 'listen') {
          expect(journey.canListen).toBe(true);
          journey.advance(ring);
          continue;
        }
        if (action === 'drift') rover.step(0.1, { drive, boost: false, lift: 0, brake: false });
        for (let n = 0; n < 40; n++) {
          rover.step(0.05, {
            drive: action === 'boost' || (action === 'drift' && n < 12) ? drive : 0,
            boost: action === 'boost',
            brake: false,
            lift: action === 'climb' ? 1 : action === 'descend' ? -1 : 0,
          });
          if (journey.step(0.05, hour, ring)) break;
        }
      }
      expect(journey.completed, world.event).toBe(true);
      if (world.event === 'choir') expect(notes).toEqual([0, 2, 1]);
    }
});
test('a nearby fork takes priority over an unrelated mineral, including after passing the gate', () => {
  const rover = new Rover(surfaces[0], cargo([]));
  const journey = new Journey(rover),
    points = route(1),
    trip = fieldTrip(rover.world, points[site.station], false);
  rover.relocate(2300);
  expect(guidance(journey, points, flags.first, 12, trip)).toMatchObject({
    action: 'hint',
    hint: 'Veil of glass  ◀ 30 m',
  });
  rover.relocate(2000);
  expect(guidance(journey, points, flags.first, 12, trip).action).toBe('enter');
});
test('legacy landings, new Atlas entries and campaign claims remain independent after reload', () => {
  expect(charted(0)).toBe(1);
  expect(charted(32)).toBe(3);
  expect(charted(64)).toBe(5);
  chartRegion(1, 2);
  chartRegion(1, 1);
  expect(readAtlas().ports[0]).toBe(7);
  expect(
    paintUnlocked(
      finishes.findIndex((p) => p.name === 'Horizon'),
      readAtlas()
    )
  ).toBe(true);
  let state = normalizePersistedPlayerState(null);
  const credits = getAvailableCredits(state);
  for (const index of [site.wonder, site.circuit, site.wildlife, site.homecoming, 6, 0, 1, 2, 3, 4, 5]) {
    logRegion(1, index);
    const reward = claim(state, index)!;
    state = normalizePersistedPlayerState(JSON.parse(JSON.stringify({ ...state, ...reward })));
    expect(claim(state, index)).toBeUndefined();
  }
  expect(readAtlas().all[0]).toBe(allDiscoveries);
  expect(state.score).toBe(3350);
  expect(getAvailableCredits(state)).toBe(credits + 200);
});
