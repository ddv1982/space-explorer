import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { site, flags, allDiscoveries } from '../src/config/discoveries';
import { charted, chartRegion, logRegion, readAtlas, paintUnlocked, finishes } from '../src/config/atlas';
import { SurveyTools, pin, cell, explored } from '../src/systems/exploration/surveyTools';
import { groups } from '../src/config/fieldGuide';
import { markerAt, routeMarkers, navigate, clue } from '../src/systems/exploration/journal';
import { guidance, automaticDiscovery } from '../src/systems/exploration/guidance';
import { fieldTrip, hourForPhase } from '../src/systems/exploration/fieldTrip';
import { Companion } from '../src/systems/exploration/companion';
import { lens } from '../src/systems/exploration/framing';
import { Rover } from '../src/systems/exploration/rover';
import { Journey } from '../src/systems/exploration/journey';
import {
  cargo,
  route,
  arrivalHour,
  extent,
  westEdge,
  landings,
  circumference,
  offsetTo,
} from '../src/systems/exploration/survey';
import { anticipation, axleMargin } from '../src/systems/exploration/forces';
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
test('backtracking does not earn a circuit but a subsequent full lap does', () => {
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
  drive(1, 945);
  expect(route.lapped).toBe(true);
});
test('wonders can be passed at speed or solved from either direction with starter equipment', () => {
  for (const world of surfaces)
    for (const edge of [0, 1]) {
      const drive = edge ? -1 : 1;
      const rover = new Rover(world, cargo([]));
      const journey = new Journey(rover);
      const entry = journey.plan.span[edge];
      for (const boost of [false, true]) {
        const trip = new Journey(rover);
        rover.relocate(entry);
        for (let i = 0; i < 1000 && trip.inWonder; i++) {
          rover.step(0.05, { drive, boost, lift: 0, brake: false });
          trip.step(0.05, 12, quiet);
        }
        expect(trip.inWonder, world.event).toBe(false);
        expect(trip.completed, world.event).toBe(false);
      }
      rover.relocate(entry);
      journey.step(0, 12, quiet);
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
            drive: action === 'cross' || action === 'boost' || (action === 'drift' && n < 12) ? drive : 0,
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
test('Obsidian Run honours a brake or coast begun on the glass even when momentum carries it past the cue', () => {
  const rover = new Rover(surfaces[2], cargo([]));
  const trip = new Journey(rover);
  rover.relocate(2300);
  const start = trip.goal;
  for (let frame = 0; frame < 900 && !trip.completed; frame++) {
    const brake = !trip.stepsDone && rover.x >= start + 148;
    const coast = trip.stepsDone === 2 && rover.x >= trip.goal + 110;
    const drive = brake || coast ? 0 : 1;
    rover.step(1 / 60, { drive, brake, boost: !!drive, lift: 0 });
    const goal = trip.goal;
    const result = trip.step(1 / 60, 12, quiet);
    if (result && trip.stepsDone !== 2) expect(rover.x - goal).toBeGreaterThan(152);
  }
  expect(trip.completed).toBe(true);
});

test('a westbound sweep keeps its target through the hold but loses it on cancellation', () => {
  const rover = new Rover(surfaces[2], cargo([]));
  const trip = new Journey(rover);
  rover.relocate(4300);
  trip.step(0, 12, quiet);
  trip.advance(quiet);
  trip.advance(quiet);
  rover.relocate(trip.goal - 140);
  rover.speed = -180;
  trip.charge(true);
  for (let i = 0; i < 13; i++) {
    rover.step(1 / 30, { drive: -1, brake: false, boost: true, lift: 0 });
    trip.step(1 / 30, 12, quiet);
  }
  expect(trip.inRange).toBe(true);
  trip.charge(false);
  expect(trip.inRange).toBe(false);
  expect(trip.completed).toBe(false);
});

test('Vesper Nine needs a real return to the middle crystal at every cadence', () => {
  for (const hz of [30, 60, 120]) {
    const rover = new Rover(surfaces[6], cargo([]));
    const journey = new Journey(rover);
    const notes: number[] = [];
    function drive(direction: number, target: number) {
      for (let n = 0; n < hz * 30 && (target - rover.x) * direction > 0; n++) {
        rover.step(1 / hz, { drive: direction, brake: false, boost: false, lift: 0 });
        journey.step(1 / hz, 12, (i) => notes.push(i));
      }
    }
    drive(1, journey.heart + 400);
    expect(notes).toEqual([0, 2]);
    drive(-1, journey.heart);
    expect(notes).toEqual([0, 2, 1]);
  }
});

test('skipping the falls keeps the road open and preserves the next step on return', () => {
  const rover = new Rover(surfaces[0], cargo([]));
  const journey = new Journey(rover),
    points = route(1),
    tools = new SurveyTools(journey, 0);
  const state = {
    journey,
    world: rover.world,
    points,
    mask: 0,
    tools,
    hour: 12,
    trip: fieldTrip(rover.world, points[site.station], false),
  };
  rover.relocate(2300);
  journey.step(0, 12, quiet);
  expect(guidance(state).hint).toContain('1/3');
  journey.advance(quiet);
  const goal = journey.goal;
  for (const x of [points[site.sampleB], 5400, 5200]) {
    rover.relocate(x);
    journey.step(0.1, 12, quiet);
    if (x === points[site.sampleB]) expect(automaticDiscovery(journey, points, 0, 12)).toBe(site.sampleB);
    expect(navigate(site.wonder, state).at).toBe(goal);
    expect(markerAt(goal, routeMarkers(state))).toBe(site.wonder);
  }
  expect(guidance(state).hint).toContain('2/3');
});
test('the Atlas previews the first objective and wildlife from the first landing on every world', () => {
  for (const [i, world] of surfaces.entries()) {
    const preview = { world, points: route(i + 1), mask: 0 };
    const journey = new Journey(new Rover(world, cargo([])), arrivalHour(i + 1));
    expect(navigate(site.wonder, preview).at, world.event).toBe(journey.goal);
    expect(navigate(site.wildlife, preview).at, world.event).toBe(journey.habitat);
    expect(clue(site.wonder, preview)).toBe(journey.current[2]);
  }
});

test('either approach reaches the same amber crystal and a local answer keeps the remote bearing', () => {
  for (const drive of [-1, 1]) {
    const rover = new Rover(surfaces[0], cargo([]));
    const journey = new Journey(rover),
      points = route(1),
      tools = new SurveyTools(journey, 0);
    rover.relocate(journey.heart - drive * 1200);
    journey.step(0, 12, quiet);
    for (let i = 0; i < 180 && !journey.stepsDone; i++) {
      rover.step(1 / 60, { drive, boost: false, brake: false, lift: 0 });
      journey.step(1 / 60, 12, quiet);
    }
    expect(journey.goal).toBe(journey.heart);
    rover.relocate(journey.goal);
    journey.step(0.5, 12, quiet);
    tools.sights.tracked = 1;
    const state = {
      journey,
      points,
      tools,
      mask: 0,
      hour: 12,
      trip: fieldTrip(rover.world, points[site.station], false),
    };
    expect(guidance(state).action).toBe('listen');
    expect(guidance(state).bearing).toContain(tools.sights.places[1][2]);
    expect(journey.advance(quiet)).toBe('wonder');
    expect(guidance(state).hint).toContain(tools.sights.places[1][2]);
  }
});

test('legacy landings, new Atlas entries and campaign claims remain independent after reload', () => {
  expect(charted(0)).toBe(1);
  expect(charted(32)).toBe(3);
  expect(charted(flags.secret)).toBe(1);
  logRegion(1, site.secret);
  expect(readAtlas().all[0]).toBe(flags.secret);
  expect(readAtlas().ports[0]).toBe(1);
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
  expect(markerAt(points[site.relay], routeMarkers(context))).toBe(site.relay);
  expect(navigate(site.relay, context).at).toBe(points[site.relay]);
  expect(markerAt(j.goal, routeMarkers(context))).toBe(site.wonder);
  pin(1, site.relay);
  expect(guidance({ journey: j, points, mask: 0, hour: 12, trip, tools }).hint).toContain(rover.world.names[2]);
  rover.relocate(points[site.relay]);
  expect(automaticDiscovery(j, points, 0, 12)).toBe(site.relay);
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

test('a sight guide ignores incidental finds but retires on a new or cleared bearing', () => {
  const tools = new SurveyTools(new Journey(new Rover(surfaces[0], cargo([]))), 0);
  tools.sights.tracked = 2;
  tools.guideTo(-6830);
  tools.recover(site.first);
  expect(tools.companion).toBe(-1);
  tools.sights.tracked = 0;
  expect(tools.companion).toBe(0);
  tools.update(1 / 60, 12);
  tools.guideTo(1250);
  tools.sights.tracked = undefined;
  tools.update(1 / 60, 12);
  expect(tools.companion).toBe(0);
});

test('tracking Basalt veins gives its clock action priority over the nearby Cinder kite', () => {
  const rover = new Rover(surfaces[2], cargo([]));
  const journey = new Journey(rover);
  const tools = new SurveyTools(journey, 0);
  const points = route(3);
  const state = {
    journey,
    tools,
    points,
    trip: fieldTrip(rover.world, points[site.station], false),
    hour: 12,
    mask: 0,
  };
  rover.relocate(tools.sights.places[1][0]);
  journey.step(0, 12, quiet);
  expect(guidance(state).label).toBe('Scan');
  tools.sights.tracked = 1;
  expect(guidance(state).label).toBe('Set Night');
});

test('a westbound guide follows east without changing the bearing, then leads on the return', () => {
  const rover = new Rover(surfaces[8], cargo([]));
  const journey = new Journey(rover);
  const tools = new SurveyTools(journey, 0);
  tools.guideTo(-2200);
  const bird = new Companion(rover, journey.plan.beat, 0);
  bird.step(0, tools.companion, 100, 0, true);
  expect(bird.facing).toBe(-1);
  for (const drive of [1, -1]) {
    for (let frame = 0; frame < 120; frame++) {
      rover.step(1 / 60, { drive, brake: false, boost: false, lift: 0 });
      tools.update(1 / 60, 12);
      bird.step(1 / 60, tools.companion, 100, 0, false);
    }
    expect(tools.companion).toBe(-1);
    expect(bird.x).toBeLessThan(0);
    expect(bird.facing).toBe(drive);
  }
});

test('a companion falls back under boost, catches up and crosses over at rest', () => {
  const rover = new Rover(surfaces[8], cargo([]));
  const bird = new Companion(rover, new Journey(rover).plan.beat, 0);
  bird.step(0, 0, 100, 0, true);
  const start = bird.x;
  rover.speed = rover.cruiseSpeed * 1.5;
  const advance = (frames: number) => {
    for (let i = 0; i < frames; i++) bird.step(1 / 60, 0, 100, 0, false);
  };
  advance(15);
  expect(bird.x).toBeLessThan(start - 20);
  advance(150);
  expect(bird.x).toBeCloseTo(start, 0);
  rover.speed = 0;
  advance(60);
  expect(bird.x).toBeGreaterThan(0);
  advance(240);
  expect(bird.opacity).toBe(0);
  rover.speed = rover.cruiseSpeed;
  advance(10);
  expect(bird.opacity).toBe(0);
  rover.travel += 200;
  bird.step(1 / 60, 0, 100, 0, true);
  expect(bird.opacity).toBeGreaterThan(0);
  expect(bird.opacity).toBeLessThan(1);
});

test('a companion glides over the bumps under the pilot', () => {
  const loose: string[] = [];
  for (const world of surfaces) {
    if (world.vehicle === 'Skimming') continue; // Swimmers follow the waterline.
    for (const boost of [false, true]) {
      const rover = new Rover(world, cargo([]), landings[0]);
      const bird = new Companion(rover, 1, 0);
      // What the pilot sees is height in the picture, which itself rides part of every hill.
      const shake = [0, 0];
      const past = [
        [0, 0],
        [0, 0],
      ];
      for (let frame = 0; frame < 2400; frame++) {
        rover.step(1 / 60, { drive: 1, brake: false, boost, lift: 0 });
        bird.step(1 / 60, 0, 120, 0, !frame);
        for (const [i, y] of [rover.y - lens(rover), bird.y - lens(rover)].entries()) {
          const [last, earlier] = past[i];
          if (frame > 2) shake[i] += Math.abs(y - 2 * last + earlier);
          past[i] = [y, last];
        }
        expect(bird.y).toBeGreaterThan(rover.y + 40);
      }
      const passed = shake[1] / shake[0];
      if (passed > 0.35) loose.push(world.event + (boost ? ' boost ' : ' ') + passed.toFixed(2));
    }
  }
  expect(loose).toEqual([]);
});

test('a stopped guide stays on the bearing while casual swimmers dive away', () => {
  const rover = new Rover(surfaces[1], cargo([]));
  const animal = new Companion(rover, 1, 0);
  for (let n = 0; n < 240; n++) animal.step(1 / 120, 0, 100, n / 120, !n);
  expect(animal.lift).toBeLessThan(0);
  for (let n = 0; n < 300; n++) animal.step(1 / 60, -1, 100, n / 60, false);
  expect(animal.facing).toBe(-1);
  expect(animal.x).toBeLessThan(0);
  expect(animal.opacity).toBe(1);
});

test('bridge and inversion framing fades before either contact boundary', () => {
  for (const world of surfaces) {
    const plan = new Journey(new Rover(world, cargo([]))).plan;
    if (plan.path !== 'bridge' && plan.path !== 'inversion') continue;
    for (const side of [-1, 1]) {
      const x = plan.span[side < 0 ? 0 : 1] + side * (plan.path === 'bridge' ? axleMargin : 0);
      expect(anticipation(world, x)).toBe(0);
      expect(anticipation(world, x + side * 6)).toBeLessThan(0.01);
      expect(anticipation(world, x + side * 100)).toBeGreaterThan(0);
      expect(anticipation(world, x + side * 100)).toBeLessThan(1);
    }
  }
});

test('the return leg and hidden wonder follow the current objective', () => {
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
  pin(1, site.secret);
  expect(guidance(state).label).toBe('Ride echo');
  expect(guidance({ ...state, mask: flags.secret }).action).toBe('hint');
  pin(1, site.homecoming);
  for (const x of [600, 300]) {
    rover.relocate(x);
    journey.step(0.05, 12, quiet);
  }
  expect(guidance(state).hint).toContain('◀ 30 m');
  pin(1);
  rover.relocate(journey.plan.span[0]);
  journey.step(0, 12, quiet);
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

test('an optional echo works from every landing with starter equipment and never moves the ship', () => {
  for (const [i, world] of surfaces.entries())
    for (const pad of landings) {
      const rover = new Rover(world, cargo([]), pad);
      const journey = new Journey(rover),
        tools = new SurveyTools(journey, 0),
        points = route(i + 1);
      const state = { journey, tools, points, mask: 0, hour: 12, trip: fieldTrip(world, points[site.station], false) };
      expect(guidance(state).label).toBe('Ride echo');
      journey.toggleEcho();
      expect(guidance(state).label).toBe('End echo');
      journey.toggleEcho();
      expect(rover.x).toBe(pad);
      journey.toggleEcho();
      for (const [index, [move]] of journey.plan.echo.entries()) {
        const hour = move === 'dusk' ? 18 : move === 'night' ? 0 : move === 'dawn' ? 6 : 12;
        let result;
        for (let n = 0; n < 100 && !result; n++) {
          rover.step(0.05, {
            drive: move === 'reverse' ? -1 : move === 'drift' && n > 12 ? 0 : 1,
            boost: move === 'boost',
            brake: move === 'stop',
            lift: move === 'climb' ? 1 : move === 'descend' ? -1 : 0,
          });
          result = journey.step(0.05, hour, quiet);
        }
        expect(result, world.event + ' ' + move).toBe(index ? 'echo' : 'answer');
      }
      expect(journey.riding).toBe(false);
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

test('the hanging city transfers momentum between two roads, then releases the rover on either approach', () => {
  for (const drive of [-1, 1])
    for (const hz of [30, 60, 120]) {
      const rover = new Rover(surfaces[9], cargo([]), drive > 0 ? 6100 : 11800);
      const journey = new Journey(rover);
      const input = { drive, boost: false, brake: false, lift: 0 };
      let duration = 0,
        flips = 0,
        last = 0,
        worst = 0;
      for (let i = 0; i < 55 * hz; i++) {
        const before = rover.inverted;
        rover.step(1 / hz, input);
        if (before !== rover.inverted) flips++;
        if (rover.inverted) duration++;
        worst = Math.max(worst, Math.abs(rover.turn - last));
        last = rover.turn;
        if (flips === 2 && !journey.inWonder) break;
      }
      expect(worst).toBeLessThan(0.25);
      expect(flips).toBe(2);
      expect(duration / hz).toBeGreaterThan(30);
      expect(rover.turn).toBe(0);
    }
  // Release the drive in the rising field. Gravity still carries the
  // stopped chassis to the other face without any horizontal movement.
  const rover = new Rover(surfaces[9], cargo([]));
  rover.relocate(7070);
  const coast = { drive: 0, boost: false, brake: false, lift: 0 };
  rover.step(0.1, coast);
  expect(Math.abs(rover.vertical)).toBe(0);
  for (let i = 0; i < 36; i++) rover.step(1 / 60, { ...coast, drive: 1, boost: true });
  for (let i = 0; i < 60; i++) rover.step(1 / 60, { ...coast, brake: true });
  const x = rover.x;
  for (let i = 0; i < 180; i++) rover.step(1 / 60, coast);
  expect(rover.x).toBe(x);
  expect(rover.inverted).toBe(true);
  expect(rover.airborne).toBe(false);
});

test('a remote discovery responds to the local action before contact and still honours earlier claims', () => {
  const rover = new Rover(surfaces[11], cargo([]));
  const journey = new Journey(rover);
  const points = route(12);
  rover.relocate(points[site.secret] - 330);
  expect(automaticDiscovery(journey, points, 0, 12)).toBeUndefined();
  expect(automaticDiscovery(journey, points, 0, 18)).toBe(site.secret);
  expect(automaticDiscovery(journey, points, flags.secret, 18)).toBeUndefined();
  rover.relocate(points[site.secret]);
  expect(automaticDiscovery(journey, points, 0, 12)).toBe(site.secret);
  journey.toggleEcho();
  expect(automaticDiscovery(journey, points, 0, 18)).toBeUndefined();
});

test('releasing thrust and Boost in the wake counts before speed falls to cruise', () => {
  for (const level of [2, 5, 13])
    for (const direction of [-1, 1]) {
      const rover = new Rover(surfaces[level - 1], cargo([]));
      const journey = new Journey(rover);
      rover.relocate(journey.plan.span[direction > 0 ? 0 : 1]);
      const thrust = { drive: direction, boost: true, brake: false, lift: level === 13 ? 1 : 0 };
      for (let i = 0; i < 600 && !(journey.current?.[1] === 'drift' && journey.inRange); i++) {
        rover.step(1 / 60, thrust);
        journey.step(1 / 60, 12, quiet);
      }
      expect(journey.current?.[1]).toBe('drift');
      const before = journey.stepsDone;
      for (let i = 0; i < 16; i++) {
        rover.step(1 / 60, { drive: 0, boost: false, brake: false, lift: 0 });
        journey.step(1 / 60, 12, quiet);
      }
      expect(Math.abs(rover.speed)).toBeGreaterThan(rover.cruiseSpeed);
      expect(journey.stepsDone).toBe(before + 1);
    }
});

test('the tide moves the stopped skimmer with the water and clears on relocation', () => {
  const rover = new Rover(surfaces[11], cargo([]));
  const centre = rover.wonder.centre;
  rover.relocate(centre);
  const atRest = { drive: 0, brake: false, boost: false, lift: 0 };
  for (const hour of [18, 6]) {
    for (let i = 0; i < 240; i++) rover.step(1 / 60, atRest, 0, hour);
    expect(rover.x).toBe(centre);
    expect(rover.wheels[1]).toBeCloseTo(rover.surface(centre), 4);
    expect((rover.y - terrain(rover.world, centre)) * (hour === 18 ? 1 : -1)).toBeGreaterThan(30);
  }
  rover.relocate(0);
  expect(rover.surface(0)).toBe(terrain(rover.world, 0));
});

test('the loaded end of Gearhaven’s bridge sinks while the opposite end rises', () => {
  const rover = new Rover(surfaces[3], cargo([]));
  const mid = rover.wonder.centre;
  for (const side of [-1, 1]) {
    rover.relocate(mid + side * 600);
    for (let i = 0; i < 120; i++) rover.step(1 / 60, { drive: 0, boost: false, brake: true, lift: 0 });
    expect(rover.platform(rover.x)).toBeLessThan(12);
    expect(rover.platform(mid)).toBeGreaterThan(70);
    expect(rover.platform(mid - side * 600)).toBeGreaterThan(80);
    expect(rover.wheels[1]).toBeCloseTo(rover.surface(rover.x), 4);
  }
});

test('the moving shelf and dune leave the landing ramp level even when the pilot is far away', () => {
  for (const world of [surfaces[1], surfaces[5]]) {
    const rover = new Rover(world, cargo([]), landings[2]);
    rover.relocate(landings[2] - 860);
    let rise = 0;
    for (let i = 0; i < 120; i++) {
      rover.step(1 / 60, { drive: 1, boost: true, brake: false, lift: 0 });
      rise = Math.max(rise, Math.abs(rover.wonder.height(rover.x)));
      expect(rover.surface(rover.landing)).toBe(terrain(world, rover.landing));
    }
    expect(rise).toBeGreaterThan(10);
  }
});
