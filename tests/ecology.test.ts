import { expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';
import { surfaces } from '../src/config/surfaces';
import { Frontier } from '../src/systems/exploration/frontier';
import { Journey } from '../src/systems/exploration/journey';
import { Rover } from '../src/systems/exploration/rover';
import { cargo } from '../src/systems/exploration/survey';
import { SurveyTools } from '../src/systems/exploration/surveyTools';
import { ease } from '../src/systems/flight/passage';
import type { Light } from '../src/scenes/surface/light';

mock.module('phaser', () => ({
  default: {
    Math: {
      Clamp: (n: number, a: number, b: number) => Math.min(b, Math.max(a, n)),
      SmoothStep: (n: number, a: number, b: number) => ease((n - a) / (b - a)),
      Wrap: (x: number) => x,
    },
    BlendModes: { ADD: 1 },
    Display: { Color: { GetColor: () => 0xffffff } },
  },
}));
const { skyTraffic } = await import('../src/scenes/surface/skyTraffic');
const { phenomena } = await import('../src/scenes/surface/phenomena');
const { wildlifeView } = await import('../src/scenes/surface/wildlife');

function visit(level: number, studied = false) {
  const world = surfaces[level - 1];
  const rover = new Rover(world, cargo([]));
  rover.relocate(900);
  const journey = new Journey(rover);
  const tools = new SurveyTools(journey, 0);
  const frontier = new Frontier(world, level, 0, 0);
  const light = {
    hour: tools.awake ? 12 : 0,
    storm: 0,
    dusk: 0,
    time: 0,
    day: Number(tools.awake),
    ice: [0, 0, 0, 0],
    school: [0, 0, 0],
    view: [1, 1],
    aura: { x: 0.5, power: 0, hush: 0, gaze: false },
    detail: true,
    returning: false,
  } as Light;
  const images: Phaser.GameObjects.Image[] = [];
  const scene = {
    scale: { width: 1200, height: 720 },
    textures: { exists: () => true },
    add: {
      image(_x: number, _y: number, key: string) {
        const image = {
          scene,
          texture: { key },
          frame: { name: 0 },
          setFrame(name: number) {
            return Object.assign(this, { frame: { name } });
          },
          setDepth(depth: number) {
            return Object.assign(this, { depth });
          },
          setPosition(x: number, y: number) {
            return Object.assign(this, { x, y });
          },
          setX(x: number) {
            return Object.assign(this, { x });
          },
          setAngle(angle: number) {
            return Object.assign(this, { angle });
          },
          setDisplaySize(displayWidth: number, displayHeight: number) {
            return Object.assign(this, { displayWidth, displayHeight });
          },
          setVisible(visible: boolean) {
            return Object.assign(this, { visible });
          },
          setAlpha(alpha: number) {
            return Object.assign(this, { alpha });
          },
          setFlipX() {
            return this;
          },
          setBlendMode() {
            return this;
          },
          setTint() {
            return this;
          },
        } as unknown as Phaser.GameObjects.Image;
        if (key === 'surface-species') images.push(image);
        return image;
      },
    },
  } as unknown as Phaser.Scene;
  const traffic = skyTraffic(scene, frontier, tools);
  const flyby = phenomena(scene, world, rover);
  const wildlife = wildlifeView(scene, tools);
  function habitat(time: number, storm: number) {
    rover.relocate(journey.habitat);
    light.time = time;
    light.storm = storm;
    tools.update(0, light.hour);
    wildlife(rover.x - 600, 480, 1, light, 0, studied, false);
    return images.filter((i) => i.visible);
  }
  function tick(seconds: number, hz = 60) {
    for (let i = 0; i < seconds * hz; i++) {
      light.time += 1 / hz;
      tools.update(1 / hz, light.hour);
      traffic(light, false, 1 / hz, rover.x - 600, 480, 1, 99, 0, studied);
    }
    return images.filter((i) => i.visible);
  }
  function reveal(elapsed: number, returning: boolean) {
    light.time = elapsed;
    light.returning = returning;
    flyby(light, elapsed, 0, 0, 0, 300, 480, 1);
    return images.filter((i) => i.visible);
  }
  return { tick, reveal, habitat, light, rover, tools };
}

test('a storm tightens the wild flock and sends swimmers deeper, Still keeps its pose', () => {
  const birds = visit(4);
  const width = () => Math.abs(birds.habitat(1, 0)[0].x - 600);
  const clear = width();
  expect(Math.abs(birds.habitat(1, 1)[0].x - 600)).toBeLessThan(clear);
  const fish = visit(5);
  const surface = fish.habitat(1, 0)[0].y;
  expect(fish.habitat(1, 1)[0].y).toBeGreaterThan(surface);
  const still = visit(1);
  const pose = () => still.habitat(0, 0).map((i) => [i.x, i.y, i.angle, i.frame.name]);
  expect(pose()).toEqual(pose());
});

test('families settle on all fourteen worlds and leave on movement without claiming the survey', () => {
  for (let level = 1; level <= 14; level++) {
    const { tick, rover, tools } = visit(level);
    expect(tick(4)).toHaveLength(0);
    const family = tick(4);
    expect(family).toHaveLength(level === 2 ? 2 : 3);
    expect(family[0].displayWidth).toBeGreaterThan(family[1].displayWidth);
    if (rover.world.vehicle === 'Skimming') {
      for (const animal of family)
        expect(animal.y - animal.displayHeight * 0.38).toBeGreaterThanOrEqual(
          480 - rover.surface(300 + animal.x) - 1e-8
        );
    }
    expect(tools.friendly).toBeFalse();
    rover.speed = 45;
    expect(tick(1.2)).toHaveLength(0);
    rover.speed = 0;
    expect(tick(8)).toHaveLength(0);
  }
});

test('feeding keeps contact across refresh rates, the storm quiets feeding and a studied animal comes closer', () => {
  for (const hz of [30, 60, 120]) {
    const { tick, light } = visit(4);
    const [adult] = tick(8, hz);
    const { x, y } = adult;
    let feeding = 0;
    for (let i = 0; i < 2 * hz; i++) {
      tick(1 / hz, hz);
      expect(adult.x).toBe(x);
      expect(adult.y).toBe(y);
      feeding = Math.min(feeding, adult.angle);
    }
    expect(feeding).toBeLessThan(-15);
    light.storm = 1;
    tick(1, hz);
    expect(adult.x).toBeCloseTo(x - 48);
    expect(Math.abs(adult.angle)).toBe(0);
    expect(visit(4, true).tick(8, hz)[0].x).toBeLessThan(x);
  }
});

test('the pad, guide and daylight on a nocturnal world stay clear; a long watch can catch a migration', () => {
  const { tick, rover, tools } = visit(1);
  rover.relocate(0);
  expect(tick(9)).toHaveLength(0);
  rover.relocate(900);
  tools.guideTo(1000);
  expect(tick(9)).toHaveLength(0);
  const night = visit(8);
  night.light.hour = 12;
  expect(night.tick(9)).toHaveLength(0);
  const watch = visit(1);
  expect(watch.tick(54)).toHaveLength(7);
  expect(watch.tick(10)).toHaveLength(0);
});

test('the larger returning glider waits alongside the hull, and the nursery has four smaller rays', () => {
  const mira = visit(2);
  const first = mira.reveal(10, false)[1].displayWidth;
  const calf = mira.reveal(10, true)[1];
  expect(calf.displayWidth).toBeGreaterThan(first);
  expect(calf.x).toBeCloseTo(1200 * 0.48);
  const korra = visit(5);
  const size = korra.reveal(7, false)[0].displayWidth;
  expect(korra.reveal(7, true).filter((i) => i.displayWidth < size)).toHaveLength(4);
});
