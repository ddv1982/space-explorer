import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { Frontier } from '../src/systems/exploration/frontier';
import { Journey } from '../src/systems/exploration/journey';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';
import { SurveyTools } from '../src/systems/exploration/surveyTools';

function visit(level = 4, letter = true) {
  const world = surfaces[level - 1];
  const rover = new Rover(world, cargo([]));
  const tools = new SurveyTools(new Journey(rover), 0);
  const snapshot = Object.freeze({ letters: Object.freeze(surfaces.map(() => Number(letter))) });
  const messages = { quiet: true };
  const frontier = new Frontier(world, level, 0, 0, undefined, messages, snapshot);
  const { moments } = frontier;
  const light = { hour: 12, storm: 0 };
  function tick(seconds: number, rainbow = 0) {
    for (let i = 0; i < seconds * 20; i++) moments.step(0.05, tools, light, rainbow, false, frontier.kind);
    return moments.kind;
  }
  return { tick, rover, tools, messages, frontier, moments, light };
}

test('the visitor lands after a quiet stop and flies away on either departure heading', () => {
  for (const speed of [-25, 25]) {
    const { tick, rover, moments, light, tools } = visit();
    expect(tick(18)).toBeUndefined();
    expect(tick(3)).toBe('visitor');
    const age = moments.age;
    moments.step(0, tools, light, 0, false);
    expect(moments.age).toBe(age);
    rover.speed = speed;
    tick(0.2);
    expect(moments.launch).toBeCloseTo(0.2);
    rover.speed = 0;
    expect(tick(1)).toBeUndefined();
    expect(tick(120)).toBeUndefined();
  }
});

test('every world can receive its own awake visitor away from guides and families', () => {
  for (let level = 1; level <= surfaces.length; level++) {
    const { tick, tools, light } = visit(level);
    if (!tools.awake) light.hour = 0;
    tools.update(0, light.hour);
    expect(tick(21)).toBe('visitor');
  }
  const { tick, tools, rover } = visit(2);
  rover.relocate(tools.journey.habitat);
  tools.guideTo(600);
  expect(tick(22)).toBeUndefined();
  tools.guideTo();
  expect(tick(1)).not.toBe('visitor');
});

test('both Aurelia falls carry a cruising hull without awarding a climb', () => {
  for (const drive of [-1, 1]) {
    const { rover, tools } = visit(11);
    const { journey } = tools;
    rover.relocate(journey.heart - drive * 1200);
    const input = { drive, boost: false, brake: false, lift: 0 };
    for (const side of [-drive, drive]) {
      const fall = journey.heart + side * ((245 * Math.PI) / 2);
      for (let frame = 0; frame < 360 && drive * (fall - rover.x) > 0; frame++) {
        rover.step(1 / 60, input);
        journey.step(1 / 60, 12, () => {});
      }
      expect(Math.abs(rover.x - fall)).toBeLessThan(3);
      expect(rover.y - rover.surface(rover.x) - rover.spec.lift).toBeGreaterThan(35);
      expect(journey.stepsDone).toBe(0);
    }
  }
});

test('night rest, storm, conversation, guide and wonder each have priority', () => {
  const { light, rover, tools, messages, frontier, tick } = visit(3, false);
  light.hour = 0;
  expect(tick(22)).toBeUndefined();
  rover.speed = 130;
  light.storm = 0.6;
  expect(tick(1)).toBeUndefined();
  light.storm = 0;
  messages.quiet = false;
  expect(tick(1)).toBeUndefined();
  messages.quiet = true;
  rover.relocate(900);
  rover.speed = 130;
  expect(tick(1)).toBeUndefined();
  rover.relocate(tools.journey.heart);
  rover.speed = 130;
  expect(tick(1)).toBeUndefined();
  rover.relocate(0);
  rover.speed = 130;
  tools.guideTo(600);
  expect(tick(1)).toBeUndefined();
  tools.guideTo();
  expect(tick(1)).toBe('meteor');
  frontier.kind = 'front';
  expect(tick(0.05)).toBeUndefined();
  frontier.kind = undefined;
  expect(tick(50, 0.5)).toBeUndefined();
});

test('prints stay on one patch of ice, then a different moment can follow the cooldown', () => {
  const { tick, rover, moments } = visit(2);
  rover.relocate(4200);
  rover.speed = -152;
  rover.direction = -1;
  expect(tick(20)).toBe('prints');
  const foot = moments.anchor;
  expect(foot).toBeLessThan(rover.x);
  rover.relocate(4000);
  rover.speed = -152;
  tick(0.5);
  expect(moments.anchor).toBe(foot);
  expect(tick(100)).toBeUndefined();
  expect(tick(1, 0.3)).toBe('clearing');
  expect(tick(14)).toBe('clearing');
  expect(tick(2)).toBeUndefined();
});

test('a ten minute replay preserves the radio sequence and never repeats moments consecutively', () => {
  function replay() {
    const { tick, frontier, light, rover } = visit();
    const reference = new Frontier(rover.world, 4, 0, 0);
    const events: [number, string][] = [];
    let last;
    for (let i = 0; i < 600; i++) {
      light.hour = (12 + i / 15) % 24;
      const line = frontier.step(1, light.hour, 0, 0, true, false);
      expect(line).toBe(reference.step(1, light.hour, 0, 0, true, false));
      expect(frontier.kind).toBe(reference.kind);
      const kind = tick(1, i % 100 < 10 ? 0.2 : 0);
      if (kind && kind !== last) {
        expect(kind).not.toBe(events.at(-1)?.[1]);
        events.push([i, kind]);
      }
      last = kind;
    }
    expect(events.length).toBeGreaterThan(2);
    return events;
  }
  expect(replay()).toEqual(replay());
});
