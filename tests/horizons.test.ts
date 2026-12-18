import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { site, flags, allDiscoveries } from '../src/config/discoveries';
import { charted, chartRegion, logRegion, readAtlas, paintUnlocked, finishes } from '../src/config/atlas';
import { SurveyTools, pin, cell, explored } from '../src/systems/exploration/surveyTools';
import { groups } from '../src/config/fieldGuide';
import { markerAt, navigate, clue } from '../src/systems/exploration/journal';
import { guidance, automaticDiscovery } from '../src/systems/exploration/guidance';
import { fieldTrip, hourForPhase } from '../src/systems/exploration/fieldTrip';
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
        if (action === 'listen' || action === 'sweep') {
          expect(journey.canListen).toBe(action === 'listen');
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
  expect(guidance({ journey, points, mask: flags.first, hour: 12, trip })).toMatchObject({
    action: 'hint',
    hint: 'Veil of glass  ◀ 30 m',
  });
  rover.relocate(2000);
  const guide = () => guidance({ journey, points, mask: flags.first, hour: 12, trip });
  expect(guide()).toMatchObject({ action: 'enter', label: 'Enter trail' });
  journey.enter();
  expect(guide()).toMatchObject({ action: 'hint', label: 'Scan' });
  expect(guide().hint).toContain('1/3');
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
  for (const id of ['stories', 'skills'] as const) {
    state = normalizePersistedPlayerState({ ...state, ...claim(state, id) });
    expect(claim(state, id)).toBeUndefined();
  }
  expect(state.score).toBe(3350);
  expect(getAvailableCredits(state)).toBe(credits + 200);
});

test('the journal covers every flag and a remote landing can hear its own story first', () => {
  expect(groups.flatMap((g) => [...g.items]).sort((a, b) => a - b)).toEqual(Object.values(site));
  const rover = new Rover(surfaces[0], cargo([])),
    j = new Journey(rover);
  const tools = new SurveyTools(j, 0),
    points = route(1),
    trip = fieldTrip(rover.world, points[site.station], false);
  const context = { world: rover.world, journey: j, mask: 0, points, trip };
  expect(markerAt(points[site.relay], context)).toBe(site.relay);
  expect(navigate(site.relay, context).at).toBe(points[site.relay]);
  for (const fork of j.plan.forks) expect(markerAt(fork, context)).toBe(site.wonder);
  pin(1, site.relay);
  expect(guidance({ journey: j, points, mask: 0, hour: 12, trip, tools }).hint).toContain(rover.world.names[2]);
  rover.relocate(points[site.relay]);
  expect(automaticDiscovery(rover, points, 0)).toBe(site.relay);
  tools.recover(site.relay);
  expect(tools.pin).toBeUndefined();
  tools.update(0.1, 12);
  tools.save();
  expect(explored(1)).toBe(1 << cell(rover.x));
  expect(cell(rover.x - circumference)).toBe(cell(rover.x));
});

test('a studied guide follows the pinned route across the seam and stops at arrival', () => {
  const rover = new Rover(surfaces[0], cargo([]));
  const journey = new Journey(rover);
  const tools = new SurveyTools(journey, 0);
  const points = route(1);
  const trip = fieldTrip(rover.world, points[site.station], false);
  const state = { journey, tools, points, trip, hour: 12, mask: 0 };
  pin(1, site.secret);
  try {
    expect(guidance(state).guideDistance).toBeFalsy();
    const distance = guidance({ ...state, journal: flags.wildlife }).guideDistance!;
    expect(distance).toBe(points[site.secret] - circumference);
    tools.guideTo(distance);
    const west = { drive: -1, brake: false, boost: true, lift: 0 };
    for (let i = 0; i < 300 && tools.companion; i++) {
      rover.step(0.1, west);
      tools.update(0.1, 12);
    }
    expect(Math.abs(rover.x - points[site.secret])).toBeLessThan(100);
    expect(tools.companion).toBe(0);
  } finally {
    pin(1);
  }
});

test('the return leg and active side trail follow the current objective', () => {
  const rover = new Rover(surfaces[0], cargo([])),
    journey = new Journey(rover),
    points = route(1);
  const state = {
    journey,
    world: rover.world,
    points,
    hour: 12,
    mask: 0,
    trip: fieldTrip(rover.world, points[site.station], false),
    tools: new SurveyTools(journey, 0),
  };
  expect(guidance(state).distance).toBe(points[site.first]);
  pin(1, site.homecoming);
  for (const x of [600, 300]) {
    rover.relocate(x);
    journey.step(0.05, 12, quiet);
  }
  expect(guidance(state).hint).toContain('◀ 30 m');
  pin(1);
  rover.relocate(journey.plan.forks[0]);
  journey.enter();
  rover.relocate(journey.goal);
  journey.step(0.5, 12, quiet);
  expect(journey.stepsDone).toBe(0);
  for (let n = 0; n < 18; n++) {
    rover.step(0.05, { drive: 1, boost: true, lift: 0, brake: false });
    journey.step(0.05, 12, quiet);
  }
  expect(clue(site.wonder, state)).toBe(journey.plan.steps[1][2]);
});

test('each sight has an unobstructed action in its own region at the advertised time', () => {
  for (const [i, world] of surfaces.entries()) {
    const points = route(i + 1),
      rover = new Rover(world, cargo([])),
      journey = new Journey(rover);
    const tools = new SurveyTools(journey, 0),
      trip = fieldTrip(world, points[site.station], false);
    for (const [region, [x, when]] of tools.sights.places.entries()) {
      rover.relocate(x);
      const hour = hourForPhase(when);
      journey.step(0, hour, quiet);
      const state = { journey, points, tools, trip, hour, mask: 0 };
      expect(guidance(state), world.event).toMatchObject({ action: 'sight', region, wait: false });
      expect(guidance({ ...state, hour: (hour + 6) % 24 })).toMatchObject({ action: 'sight', region, wait: true });
    }
  }
});

test('each species responds to its own clue with starter equipment and forgets a missed encounter', () => {
  for (const [i, world] of surfaces.entries()) {
    const rover = new Rover(world, cargo([])),
      j = new Journey(rover);
    const tools = new SurveyTools(j, 0),
      points = route(i + 1),
      trip = fieldTrip(world, points[site.station], false);
    const guide = () => guidance({ journey: j, points, mask: 0, hour: 12, trip, tools }).action;
    rover.relocate(j.habitat);
    tools.update(0, 12);
    expect(guide(), world.event).toBe('hint');
    const behaviour = j.plan.encounter;
    if (behaviour === 'ancient' || behaviour === 'musical') tools.pulse();
    for (let n = 0; n < 45 && !tools.friendly; n++) {
      rover.step(0.05, {
        drive: (behaviour === 'migratory' && n < 10) || behaviour === 'playful' ? 1 : 0,
        boost: behaviour === 'playful',
        brake: false,
        lift: 0,
      });
      const hour = behaviour === 'nocturnal' ? 0 : 12;
      j.step(0.05, hour, quiet);
      tools.update(0.05, hour);
    }
    expect(guide(), world.event).toBe('study');
    rover.relocate(0);
    tools.update(0.05, 12);
    rover.relocate(j.habitat);
    tools.update(0.05, 12);
    expect(guide()).toBe('hint');
  }
});

test('a direct trail approach from every pad faces the first clue and suspends lap credit', () => {
  for (const world of surfaces)
    for (const pad of landings) {
      const rover = new Rover(world, cargo([]), pad);
      const journey = new Journey(rover);
      expect(journey.atLaunch).toBe(true);
      journey.approachTrail();
      expect(journey.fork).toBeGreaterThanOrEqual(0);
      journey.enter();
      expect(journey.atLaunch).toBe(false);
      expect(Math.sign(journey.goal - rover.x)).toBe(rover.direction);
      expect(journey.restarting).toBe(true);
      expect(journey.lapped).toBe(false);
    }
});

test('each vehicle can earn a skill bonus with starter equipment after an intentional boost', () => {
  for (const world of surfaces) {
    const rover = new Rover(world, cargo([]));
    let earned = false;
    for (let i = 0; i < 60; i++) {
      const drive = i < 38;
      rover.step(0.05, { drive: drive ? 1 : 0, boost: drive, brake: !drive && world.vehicle === 'Atlas', lift: 0 });
      if (rover.skill(0.05)) earned = true;
    }
    expect(earned, world.event).toBe(true);
  }
});
