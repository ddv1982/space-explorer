import { expect, test } from 'bun:test';
import { bonds, visitors } from '@/config/atlas';
import { site } from '@/config/discoveries';
import { surfaces } from '@/config/surfaces';
import { requestWonder } from '@/scenes/surface/wonders/wonder';
import { Journey } from '@/systems/exploration/journey';
import { Rover } from '@/systems/exploration/rover';
import { cargo } from '@/systems/exploration/survey';
import { pin, SurveyTools } from '@/systems/exploration/surveyTools';
import { Visitor } from '@/systems/exploration/visitor';
import { wonderStage } from './helpers/wonderStage';

function drive(visitor: Visitor, rover: Rover, seconds: number, storm = 0) {
  let replies = 0;
  for (let frame = 0; frame < Math.round(seconds * 30); frame++) {
    visitor.step(1 / 30, 12, rover.speed, true);
    if (visitor.respond(1 / 30, rover, 12, storm)) replies++;
  }
  return replies;
}

test('all fourteen live rigs respond, but only a calm exchange at contact leaves a memory', async () => {
  for (const [i, world] of surfaces.entries()) {
    const level = i + 1;
    const wonder = await requestWonder(world, new AbortController().signal);
    if (!wonder) throw Error(world.event);
    visitors.add(level, 3);
    function approach(boost = false) {
      const stage = wonderStage(wonder!, level, 360, 740);
      const { visitor, rover } = stage;
      drive(visitor, rover, 19);
      expect(visitor.inviting).toBe(true);
      rover.boosting = boost;
      return stage;
    }
    const rushed = approach(true);
    rushed.visitor.call();
    const quiet = approach();
    const friendly = approach();
    friendly.visitor.call();
    for (const { visitor, rover } of [quiet, rushed, friendly]) {
      expect(drive(visitor, rover, wonder.tempo.met - 10)).toBe(0);
      expect(visitor.gesture(true)).toBe(0);
    }
    expect(rushed.visitor.gesture(false)).toBeLessThan(-0.9);
    expect(friendly.visitor.warmth).toBeGreaterThan(0.9);
    // Sample on approach. The swallow has already crossed the top of the frame three seconds after contact.
    expect(friendly.scenery(1340, 500, 1, 25)).not.toEqual(rushed.scenery(1340, 500, 1, 25));
    expect(bonds.read()[i]).toBe(0);
    expect(drive(quiet.visitor, quiet.rover, 4)).toBe(0);
    expect(drive(rushed.visitor, rushed.rover, 4)).toBe(0);
    expect(bonds.read()[i]).toBe(0);
    expect(drive(friendly.visitor, friendly.rover, 4)).toBe(1);
    expect(visitors.read()[i]).toBe(7);
    expect(bonds.read()[i]).toBe(1);
    const back = approach();
    expect(back.visitor.familiar).toBe(true);
    expect(back.visitor.warmth).toBeGreaterThan(0.25);
    expect(drive(back.visitor, back.rover, 22)).toBe(0);
  }
});

test('a storm extends the quiet needed after a boost; a photo or departure cannot complete it', () => {
  const tempo = { ripple: 11, gaze: 28, descent: 40, greeting: 17, met: 20 };
  const rover = new Rover(surfaces[6], cargo([]));
  visitors.add(7, 7);
  const visitor = new Visitor(7, tempo);
  drive(visitor, rover, 29);
  visitor.call();
  rover.speed = -rover.cruiseSpeed;
  drive(visitor, rover, 2);
  rover.speed = 0;
  expect(drive(visitor, rover, 1.8, 1)).toBe(0);
  visitor.part(0.1);
  expect(drive(visitor, rover, 2)).toBe(0);
  const photo = new Visitor(7, tempo);
  photo.pose('descent', 19);
  photo.call();
  expect(drive(photo, rover, 5)).toBe(0);
});

test('light trails prefer the present hour, yield to pins, expire and never grant a sight', () => {
  const rover = new Rover(surfaces[4], cargo([]));
  const tools = new SurveyTools(new Journey(rover), 0);
  tools.follow(12);
  expect(tools.trail?.[2]).toBe('Coral doorway');
  pin(5, site.first);
  tools.update(0.1, 12);
  pin(5);
  expect(tools.trail).toBeUndefined();
  tools.follow(22);
  expect(tools.trail?.[2]).toBe('First bloom');
  rover.speed = 100;
  for (let i = 0; i < 200; i++) tools.update(0.1, 22);
  expect(tools.trail).toBeDefined();
  rover.relocate(1550);
  tools.update(0.1, 22);
  expect(tools.trail).toBeUndefined();
  expect(tools.sights.recorded).toBe(0);
  tools.follow(6);
  expect(tools.trail?.[2]).toBe('The seed bed');
  for (let i = 0; i < 170; i++) tools.update(0.1, 6);
  expect(tools.trail).toBeUndefined();
  tools.sights.recorded = 7;
  tools.follow(12);
  expect(tools.trail).toBeUndefined();
});
