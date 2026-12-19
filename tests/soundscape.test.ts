import { expect, mock, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { readAtlas } from '../src/config/atlas';
import { flags, site } from '../src/config/discoveries';
import { discoveryLedger } from '../src/systems/exploration/discoveryLedger';
import { fieldTrip } from '../src/systems/exploration/fieldTrip';
import { Journey } from '../src/systems/exploration/journey';
import { Rover } from '../src/systems/exploration/rover';
import { cargo, route } from '../src/systems/exploration/survey';
import { SurveyTools } from '../src/systems/exploration/surveyTools';
import { Frontier } from '../src/systems/exploration/frontier';
import type { Light } from '../src/scenes/surface/light';

const starts: [number, number][] = [];
const shelter = mock(() => {});
const outside = mock(() => {});
const filters: number[] = [];
const parameter = { setTargetAtTime() {} };
function node() {
  return {
    connect: () => node(),
    disconnect() {},
    start() {},
    stop() {},
    gain: parameter,
    pan: parameter,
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
mock.module('../src/scenes/cinematics/radio', () => ({ preloadPortrait() {} }));
mock.module('../src/scenes/surface/panels', () => ({ touchControls: () => false }));
const { fieldSurvey } = await import('../src/scenes/surface/fieldSurvey');
const { soundscape } = await import('../src/scenes/surface/soundscape');
const light = { eyeX: 0, cyclone: 0, turn: 0, storm: 1, day: 1, breach: 0, swell: 0 } as Light;
function visit(level: number, ferry?: Journey['ferry']) {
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
  const mix = soundscape(tools, frontier, 0, radio)!;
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

test('A first stop and an early Answer record discoveries without doubling the lamp notes', () => {
  for (const level of [1, 6]) {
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
      note() {},
      speak() {},
      tick() {},
    };
    const survey = fieldSurvey(
      { tools, frontier, snapshot, log, points, trip, messages },
      { board() {}, wonderStep() {}, sight() {}, setHour() {} }
    );
    const brake = { drive: 0, brake: true, boost: false, lift: 0 };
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
