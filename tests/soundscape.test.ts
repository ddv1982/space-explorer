import { expect, mock, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { bonds, readAtlas, visitors } from '../src/config/atlas';
import { flags, site } from '../src/config/discoveries';
import { discoveryLedger } from '../src/systems/exploration/discoveryLedger';
import { fieldTrip } from '../src/systems/exploration/fieldTrip';
import { Journey } from '../src/systems/exploration/journey';
import { Rover } from '../src/systems/exploration/rover';
import { cargo, route } from '../src/systems/exploration/survey';
import { pin, SurveyTools } from '../src/systems/exploration/surveyTools';
import { Frontier } from '../src/systems/exploration/frontier';
import { Visitor } from '../src/systems/exploration/visitor';
import type { Guest, Wonder } from '../src/scenes/surface/wonders/wonder';
import type { Light } from '../src/scenes/surface/light';

const starts: [number, number][] = [];
const shelter = mock(() => {});
let exposure = 0;
const outside = mock((_light: Light, power: number) => {
  exposure = power;
});
const gains: number[] = [];
const pans: number[] = [];
const filters: number[] = [];
const parameter = { setTargetAtTime() {} };
function node() {
  return {
    connect: () => node(),
    disconnect() {},
    start() {},
    stop() {},
    gain: {
      setTargetAtTime(v: number) {
        gains.push(v);
      },
    },
    pan: {
      setTargetAtTime(v: number) {
        pans.push(v);
      },
    },
    delayTime: parameter,
    playbackRate: parameter,
    frequency: {
      setTargetAtTime(value: number) {
        filters.push(value);
      },
    },
  };
}
const context = {
  currentTime: 0,
  createGain: node,
  createDelay: node,
  createBiquadFilter: node,
  createStereoPanner: node,
  createOscillator: node,
  createBufferSource: () => ({ ...node(), buffer: null }),
};
mock.module('../src/systems/AudioManager', () => ({
  audioManager: {
    setMusicIntensity() {},
    speech: { preload() {} },
    ambience: () => ({ environment: { context } }),
    playDiscoveryNote: (tone: number) => starts.push([Math.round(context.currentTime * 1000), tone]),
  },
}));
mock.module('../src/scenes/surface/vehicleSound', () => ({
  vehicleSound: () => ({ update() {}, idle() {}, destroy() {} }),
}));
mock.module('../src/scenes/surface/weatherSound', () => ({
  weatherSound: () => ({ shelter, update: outside, destroy() {} }),
}));
mock.module('../src/systems/audio/landscape', () => ({
  landscapeLoop: () => ({ mix() {}, stop() {} }),
}));
mock.module('../src/scenes/cinematics/radio', () => ({
  preloadPortrait() {},
  receiver() {
    const node = { hidden: true, append() {} };
    return { node, speak: () => (node.hidden = false) };
  },
}));
mock.module('../src/ui/dom', () => ({ h: () => ({}) }));
const { notices } = await import('../src/scenes/surface/notices');
mock.module('../src/scenes/surface/panels', () => ({ touchControls: () => false }));
const { fieldSurvey } = await import('../src/scenes/surface/fieldSurvey');
const { swallowSong } = await import('../src/scenes/surface/wonders/swallowSong');
const { citySong } = await import('../src/scenes/surface/wonders/citySong');
const tempo = { ripple: 11, gaze: 28, descent: 37, greeting: 15, met: 24 };
const wonder = { tempo, song: swallowSong } as unknown as Wonder;
const city = { tempo, song: citySong } as unknown as Wonder;
const { soundscape } = await import('../src/scenes/surface/soundscape');
const light = {
  eyeX: 0,
  cyclone: 0,
  turn: 0,
  wind: 0,
  storm: 1,
  day: 1,
  breach: 0,
  swell: 0,
  aura: { x: 0.5, power: 0, hush: 0 },
} as Light;
function visit(level: number, ferry?: Journey['ferry'], ports = 0) {
  gains.length = pans.length = 0;
  exposure = 0;
  starts.length = 0;
  filters.length = 0;
  context.currentTime = 0;
  shelter.mockClear();
  outside.mockClear();
  const rover = new Rover(surfaces[level - 1], cargo([]));
  const journey = new Journey(rover, 12, ferry);
  const radio = { onAir: false };
  const tools = new SurveyTools(journey, 0);
  const frontier = new Frontier(rover.world, level, 0, 0);
  const mix = soundscape(tools, frontier, ports, radio)!;
  rover.relocate(journey.heart);
  function drive(ms: number) {
    for (let i = 0; i < ms; i += 10) {
      journey.step(0.01, 12, () => {});
      context.currentTime += 0.01;
      mix.update(light);
    }
  }
  return { rover, journey, mix, drive, radio, tools, frontier };
}

test('the city under the ice knocks twice, and never once its pilot has turned away', () => {
  const { tools, frontier, mix: other } = visit(2);
  other.destroy();
  tools.journey.rover.relocate(1500);
  const visitor = new Visitor(2, tempo);
  const mix = soundscape(tools, frontier, 0, { onAir: false }, { current: { visitor, living: city } })!;
  function listen(kind: 'gaze' | 'descent', from: number, to: number) {
    starts.length = 0;
    for (let age = from; age < to; age += 0.05) {
      visitor.pose(kind, age);
      context.currentTime += 0.05;
      mix.update(light);
    }
    return starts.length;
  }
  listen('gaze', 5, 5.9);
  expect(listen('gaze', 5.9, 6.4)).toBe(1);
  expect(listen('gaze', 6.4, 7)).toBe(1);
  expect(listen('gaze', 7, 12.8)).toBe(0);
  listen('descent', 6, 6.8);
  expect(listen('descent', 6.8, 8.2)).toBe(2);
  visitor.leaving = true;
  expect(listen('descent', 17, 19)).toBe(0);
  mix.destroy();
});

test('the swallow of light calls one note at a time, and a menu silences the rest', () => {
  const { tools, frontier, mix: other } = visit(1);
  other.destroy();
  tools.journey.rover.relocate(1500);
  const visitor = new Visitor(1, wonder.tempo);
  const mix = soundscape(tools, frontier, 0, { onAir: false }, { current: { visitor, living: wonder } })!;
  function listen(from: number, to: number) {
    starts.length = 0;
    for (let age = from; age < to; age += 0.05) {
      visitor.pose('descent', age);
      context.currentTime += 0.05;
      mix.update(light);
    }
    return starts.length;
  }
  listen(17, 18.4);
  expect(listen(18.4, 18.7)).toBe(1);
  expect(listen(18.7, 19.2)).toBe(1);
  // Photo mode stops the drive. Nothing may be waiting on the bus.
  starts.length = 0;
  mix.idle();
  context.currentTime += 5;
  expect(starts).toEqual([]);
  expect(listen(19.2, 20.4)).toBe(2);
  // Turning into the grotto ends the call halfway.
  listen(17, 18.4);
  visitor.leaving = true;
  expect(listen(18.4, 20.4)).toBe(0);
  mix.destroy();
});

test('Bastion rings one pair per stop, even on a long wait or an Atlas visit', () => {
  for (const ferry of ['safe', 'missing', undefined] as const) {
    const { drive, rover, mix } = visit(6, ferry);
    drive(10000);
    expect(starts.map(([, tone]) => tone)).toEqual([-9, -2]);
    expect(Math.abs(starts[1][0] - starts[0][0] - 1280)).toBeLessThan(100);
    expect(shelter).toHaveBeenCalledTimes(1);
    expect(filters).toContain(230);
    rover.speed = -60;
    drive(2000);
    expect(outside).toHaveBeenCalled();
    rover.speed = 0;
    drive(4000);
    expect(starts.map(([, tone]) => tone)).toEqual([-9, -2, -9, -2]);
    mix.destroy();
  }
});

test('Lumen rings three times. Radio and menus cancel outstanding notes until a new stop', () => {
  const { drive, rover, radio, mix } = visit(1);
  drive(7000);
  expect(starts.map(([, tone]) => tone)).toEqual([0, 7, 14]);
  for (const onAir of [true, false]) {
    rover.speed = 40;
    drive(300);
    rover.speed = 0;
    drive(500);
    if (onAir) radio.onAir = true;
    else mix.idle();
    drive(400);
    radio.onAir = false;
    drive(5500);
  }
  expect(starts.map(([, tone]) => tone)).toEqual([0, 7, 14, 0, 0]);
  mix.destroy();
});

test('Aurelia shelters a dive after the climb, then opens the weather on ascent', () => {
  const { drive, rover, journey, mix } = visit(11);
  drive(300);
  expect(shelter).not.toHaveBeenCalled();
  rover.relocate(journey.goal);
  rover.altitude = 40;
  rover.wonder.response = 0.7;
  drive(600);
  expect(journey.stepsDone).toBe(1);
  rover.relocate(journey.heart);
  rover.wonder.response = 0.2;
  drive(1000);
  expect(shelter).toHaveBeenCalledTimes(1);
  expect(filters).toContain(230);
  outside.mockClear();
  rover.wonder.response = 0.7;
  drive(400);
  expect(outside).toHaveBeenCalled();
  expect(starts).toEqual([]);
  mix.destroy();
});

function surveyVisit(level: number, visitor?: Visitor, timed?: ReturnType<typeof notices>) {
  const { journey, mix, tools, frontier, rover } = visit(level);
  const snapshot = readAtlas();
  const log = discoveryLedger(new Map(), tools, snapshot, false, () => {});
  const points = route(level);
  const trip = fieldTrip(rover.world, points[site.station], false);
  const messages = {
    quiet: false,
    onAir: false,
    clear() {},
    guidance: () => '',
    clearNote() {},
    recorded() {},
    receipt() {},
    note() {},
    speak() {},
    tick() {},
  };
  const guest: Guest = visitor ? { current: { visitor, living: wonder } } : {};
  const survey = fieldSurvey(
    {
      tools,
      frontier,
      snapshot,
      log,
      points,
      trip,
      messages: timed ?? messages,
      guest,
    },
    { board() {}, wonderStep() {}, sight() {}, setHour() {} }
  );
  const brake = { drive: 0, brake: true, boost: false, lift: 0 };
  function drive(seconds: number) {
    for (let i = 0; i < seconds * 30; i++) {
      survey.drive(1 / 30, 12, brake, 0);
      survey.tick(1 / 30);
    }
  }
  return { journey, mix, survey, brake, log, rover, messages, guest, tools, drive };
}

test('A first stop and an early Answer record discoveries without doubling the lamp notes', () => {
  for (const level of [1, 6]) {
    const { journey, mix, survey, brake, log } = surveyVisit(level);
    // Finish the approach step first and then let real physics hold the brake.
    journey.advance(() => {});
    expect(log.mask & flags.wonder).toBe(0);
    for (let i = 0; i < 500; i++) {
      context.currentTime += 0.01;
      survey.drive(0.01, 12, brake, 0);
      if (level === 1 && i === 60) survey.interact(12);
      survey.tick(0.01);
      mix.update(light);
    }
    expect(log.mask & flags.wonder).toBe(flags.wonder);
    expect(starts.map(([, tone]) => tone)).toEqual(level === 1 ? [0, 7, 14] : [-9, -2]);
    mix.destroy();
  }
});

test('Vesper accepts only low, high, middle despite a jump and a missed crystal', () => {
  const { journey, mix, survey, brake, rover } = surveyVisit(7);
  for (const step of [2, 0, 2, 1, 2]) {
    rover.relocate(journey.stepX(step));
    rover.wonder.chime = 1;
    context.currentTime += 0.1;
    survey.drive(0.02, 12, brake, 0);
    mix.update(light);
  }
  expect(journey.completed).toBe(true);
  expect(starts.map(([, tone]) => tone)).toEqual([0, 15, 7]);
  mix.destroy();
});

test('the first sign reaches every landing pad with the arrival note and radio enabled', () => {
  for (let level = 1; level <= surfaces.length; level++) {
    for (const delay of [0, 12]) {
      const panel = { hidden: true, toggleAttribute() {}, replaceChildren() {} };
      const messages = notices({ append() {} } as never, panel as never);
      const { mix, survey, brake, rover, guest } = surveyVisit(level, undefined, messages);
      messages.note('Landing', 'First steps', 5);
      rover.relocate(rover.landing);
      const arrival = new Visitor(level, tempo);
      for (let i = 0; i < 750; i++) {
        if (i === delay * 50) guest.current = { visitor: arrival, living: wonder };
        survey.drive(0.02, 12, brake, 0);
        survey.tick(0.02);
      }
      expect(messages.onAir).toBe(true);
      expect([level, delay, arrival.kind]).toEqual([level, delay, 'ripple']);
      expect(arrival.age).toBeCloseTo(15 - Math.max(10, delay), 1);
      mix.destroy();
    }
  }
});

test('a call shares the pad with the radio and the echo, but riding away interrupts it', () => {
  for (const ride of [true, false]) {
    visitors.add(5, 7);
    const visitor = new Visitor(5, tempo);
    const { survey, mix, drive, messages, rover, journey } = surveyVisit(5, visitor);
    rover.relocate(rover.landing);
    messages.quiet = true;
    drive(20);
    messages.onAir = true;
    messages.quiet = false;
    expect(survey.contact()).toContain('Hold E');
    survey.sweep(12);
    expect(journey.riding).toBe(false);
    expect(survey.guide(12).action).toBe('echo');
    if (ride) survey.interact(12);
    drive(15);
    expect(bonds.read()[4]).toBe(ride ? 0 : 1);
    if (!ride) expect(survey.contact()).toContain('young');
    mix.destroy();
  }
});

test('calling the light swallow neither launches nor redirects a Mist swallow', () => {
  visitors.add(1, 7);
  for (const active of [false, true]) {
    const visitor = new Visitor(1, tempo);
    const { survey, mix, drive, messages, rover, log, tools } = surveyVisit(1, visitor);
    rover.relocate(rover.landing);
    for (let id = 0; id <= site.station; id++) log.recover(id);
    log.recover(site.wildlife);
    messages.quiet = true;
    drive(10 + tempo.met - 3);
    const focus = survey.guide(12, true);
    expect(focus.hint).toContain('Ferryman’s bell');
    expect(focus.guideDistance).toBeTruthy();
    const direction = active ? -Math.sign(focus.guideDistance!) : 0;
    if (active) tools.guideTo(direction * 500);
    survey.sweep(12);
    drive(4);
    expect(visitor.answered).toBe(true);
    expect(tools.companion).toBe(direction);
    expect(!!tools.trail).toBe(!active);
    mix.destroy();
  }
});

test('Weather follows the wake, tide, eclipse, counterweight and flight formation in either direction', () => {
  for (const level of [2, 4, 5, 8, 12, 13]) {
    const { drive, rover, journey, mix } = visit(level);
    drive(100);
    expect(exposure).toBe(1);
    rover.wonder.response = 1;
    drive(100);
    expect(exposure).toBeCloseTo(0.32);
    if (level === 13) {
      journey.advance(() => {});
      journey.advance(() => {});
      rover.altitude = -20;
      drive(100);
      expect(exposure).toBe(1);
    }
    if (level === 4) {
      for (const side of [-0.8, 0.8]) {
        rover.wonder.balance = side;
        drive(100);
        expect(pans).toContain(side);
      }
    }
    rover.relocate(journey.plan.span[0] - 400);
    drive(100);
    expect(exposure).toBe(1);
    expect(starts).toEqual([]);
    mix.destroy();
  }
});

test('The glass cools on braking and the gravity field thins wind before the wheels turn', () => {
  const glass = visit(3);
  glass.rover.speed = glass.rover.cruiseSpeed;
  glass.drive(100);
  expect(gains).toContain(0.065);
  glass.rover.speed = 0;
  glass.rover.wonder.response = 1;
  gains.length = 0;
  glass.drive(100);
  expect(gains).not.toContain(0.065);
  glass.mix.destroy();
  const gravity = visit(10);
  gravity.rover.relocate(gravity.journey.plan.span[0] + 480);
  gravity.drive(100);
  expect(gravity.rover.inverted).toBe(false);
  expect(exposure).toBeLessThan(1);
  gravity.mix.destroy();
});

test('The calf, sail and lighthouse have a single response, longer for restored ports and silent under dialogue', () => {
  for (const [level, ports] of [
    [2, 0],
    [9, 0],
    [14, 0],
    [14, 6],
  ]) {
    const { drive, rover, mix, journey, radio } = visit(level, undefined, ports);
    const pitch = 220 * 2 ** (rover.world.chord[level === 9 ? 1 : 0] / 12);
    journey.step(0, 12, () => {});
    rover.relocate(journey.stepX(1));
    drive(500);
    expect(filters).not.toContain(pitch);
    journey.advance(() => {});
    journey.advance(() => {});
    radio.onAir = true;
    drive(100);
    expect(filters).not.toContain(pitch);
    radio.onAir = false;
    drive(400);
    expect(filters).toContain(pitch);
    drive(1200);
    filters.length = 0;
    drive(180);
    expect(filters.includes(pitch)).toBe(ports > 0);
    drive(4000);
    filters.length = 0;
    drive(500);
    expect(filters).not.toContain(pitch);
    expect(starts).toEqual([]);
    mix.destroy();
  }
});

// Last, because the shared journal remembers the wonder.
test('a view framed during the descent gets its answer while the camera is still open', () => {
  const visitor = new Visitor(1, wonder.tempo);
  const { journey, mix, survey, brake, rover } = surveyVisit(1, visitor);
  rover.relocate(1500);
  visitor.pose('descent', 10);
  const { step } = journey;
  journey.step = () => 'wonder';
  survey.drive(0.01, 12, brake, 0);
  journey.step = step;
  survey.part(0.1, true);
  expect(survey.swell).toBe(false);
  for (let i = 0; i < 20; i++) survey.part(0.1, true);
  expect(visitor.active).toBe(false);
  expect(survey.swell).toBe(true);
  mix.destroy();
});

test('a discovery during the descent is recorded, but its fanfare and the finale wait', () => {
  const visitor = new Visitor(1, wonder.tempo);
  const { journey, mix, survey, brake, log, messages, rover } = surveyVisit(1, visitor);
  rover.relocate(1500);
  log.takeCompletion = () => true;
  messages.quiet = true;
  visitor.pose('descent', 10);
  const { step } = journey;
  journey.step = () => 'wonder';
  survey.drive(0.01, 12, brake, 0);
  journey.step = step;
  expect(log.mask & flags.wonder).toBe(flags.wonder);
  expect(survey.swell).toBe(false);
  expect(survey.takeCompletion()).toBe(false);
  visitor.kind = undefined;
  survey.drive(0.01, 12, brake, 0);
  expect(survey.swell).toBe(true);
  survey.tick(15);
  rover.speed = 0;
  expect(survey.drive(0.01, 12, brake, 0)).toBe(true);
  messages.guidance = () => 'Wave rider · +300 pts';
  expect(survey.drive(0.01, 12, brake, 0)).toBe(false);
  expect(survey.takeCompletion()).toBe(false);
  messages.guidance = () => '';
  expect(survey.takeCompletion()).toBe(true);
  mix.destroy();
});

test('a secret, a lap and a skill do not cover the city, but are recorded', () => {
  const visitor = new Visitor(2, tempo);
  const { journey, mix, survey, brake, log, messages, rover } = surveyVisit(2, visitor);
  rover.relocate(1500);
  const cards: string[] = [],
    receipts: string[] = [];
  Object.assign(messages, {
    quiet: true,
    note: (name: string) => cards.push(name),
    recorded: (name: string) => receipts.push(name),
    receipt: (text: string) => receipts.push(text),
  });
  visitor.pose('descent', 14);
  // Also while it dissolves.
  visitor.leaving = true;
  const { step } = journey;
  journey.step = () => 'echo';
  survey.drive(0.01, 12, brake, 0);
  journey.step = () => 'circuit';
  rover.skill = () => 'Long glide';
  log.award = () => 'Reward';
  survey.drive(0.01, 12, brake, 0);
  journey.step = step;
  rover.skill = () => undefined;
  expect(log.journal & flags.secret).toBe(flags.secret);
  expect(cards).toEqual([]);
  expect(receipts).toHaveLength(3);
  expect(receipts).toContain('Full circuit');
  expect(receipts).toContain('Long glide · Reward');
  expect(survey.swell).toBe(false);
  visitor.kind = undefined;
  survey.drive(0.01, 12, brake, 0);
  expect(survey.swell).toBe(true);
  mix.destroy();
});

test('a line that a pinned discovery hides does not wake the controls', () => {
  const { journey, mix, survey, brake, messages, rover } = surveyVisit(3);
  rover.relocate(journey.habitat);
  rover.speed = 0;
  // As a Journal line does: it gives way to a bearing.
  messages.guidance = ((local: boolean) => (local ? '' : 'Journal · Cinder kite')) as typeof messages.guidance;
  expect(survey.guide(12).bearing).toBeUndefined();
  expect(survey.drive(0.01, 12, brake, 0)).toBe(false);
  pin(3, site.station);
  expect(survey.guide(12).bearing).toBeTruthy();
  expect(survey.drive(0.01, 12, brake, 0)).toBe(true);
  pin(3);
  mix.destroy();
});
