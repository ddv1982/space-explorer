import { expect, test } from 'bun:test';
import type Phaser from 'phaser';
import type { Light } from '../src/scenes/surface/light';
import { returning } from '../src/scenes/surface/returning';
import type { Rover } from '../src/systems/exploration/rover';

class Layer {
  visible = true;
  angle = 0;
  alpha = 1;
  x = 0;
  y = 0;
  width = 0;
  height = 0;
  tint = 0xffffff;
  constructor(
    readonly key: string,
    readonly frame?: string
  ) {}
  setOrigin() {
    return this;
  }
  setDepth() {
    return this;
  }
  setVisible(visible: boolean) {
    return Object.assign(this, { visible });
  }
  setPosition(x: number, y: number) {
    return Object.assign(this, { x, y });
  }
  setRotation(angle: number) {
    return Object.assign(this, { angle });
  }
  setScale(width: number, height = width) {
    return Object.assign(this, { width, height });
  }
  setAlpha(alpha: number) {
    return Object.assign(this, { alpha });
  }
  setTint(tint: number) {
    return Object.assign(this, { tint });
  }
}

function lake(loaded = true) {
  const layers: Layer[] = [];
  const scene = {
    scale: { width: 1280, height: 720 },
    textures: { exists: (key: string) => key === 'surface-return' || (loaded && key === 'surface-ferry') },
    add: {
      image(_x: number, _y: number, key: string, frame?: string) {
        const layer = new Layer(key, frame);
        layers.push(layer);
        return layer;
      },
    },
  } as unknown as Phaser.Scene;
  const draw = returning(scene, { world: { event: 'shoal' } } as Rover)!;
  function update(time: number, day = 1, storm = 0, branch = 0, region = 0) {
    const light = {
      time,
      day,
      storm,
      view: [0.8, 0.9, 0.1, 0.05],
      weight: (index: number) => +(index === region),
    } as unknown as Light;
    draw(0, 0, 1, light, branch);
  }
  return { layers, update };
}

test('the crossing fades at the shores and clears every layer in the valley or another region', () => {
  const { layers, update } = lake();
  expect(layers.map((l) => l.frame)).toEqual(['0', '1', '2', '3']);
  update(24);
  const peak = layers.map((l) => l.alpha);
  for (const time of [1, 47]) {
    update(time);
    expect(layers.every((l, i) => l.visible && l.alpha > 0 && l.alpha < peak[i])).toBe(true);
  }
  update(24, 1, 0, 0.5);
  expect(layers.map((l) => l.alpha)).toEqual(peak.map((a) => a / 2));
  for (const [t, branch, region] of [
    [48, 0, 0],
    [24, 1, 0],
    [24, 0, 1],
  ]) {
    update(t, 1, 0, branch, region);
    expect(layers.every((l) => !l.visible)).toBe(true);
    update(24);
    expect(layers.every((l) => l.visible)).toBe(true);
  }
  expect(layers).toHaveLength(4);
});

test('the lamps ride with the ferry while reflected light and spray respond independently', () => {
  const { layers, update } = lake();
  const [reflection, boat, lamps, foam] = layers;
  update(12);
  const day = structuredClone(layers);
  expect(boat.width * 260).toBeCloseTo(50, 0);
  update(12, 0);
  expect(boat.tint).toBeLessThan(day[1].tint);
  expect(lamps.alpha).toBeGreaterThan(day[2].alpha);
  expect(reflection.alpha).toBeGreaterThan(day[0].alpha);
  update(12, 0, 1);
  expect(Math.abs(boat.angle)).toBeGreaterThan(Math.abs(day[1].angle));
  expect([lamps.x, lamps.y, lamps.angle]).toEqual([boat.x, boat.y, boat.angle]);
  expect(reflection.angle).toBe(0);
  expect(reflection.height).toBeLessThan(day[0].height);
  expect(foam.height).toBeGreaterThan(day[3].height);
  update(0);
  const still = structuredClone(layers);
  expect(boat.angle).toBe(0);
  expect(boat.x).toBeCloseTo(804.8);
  update(30, 0, 1);
  update(0);
  expect(structuredClone(layers)).toEqual(still);
});

test('an unavailable sheet uses the cached local silhouette without requesting any sprite frames', () => {
  const { layers, update } = lake(false);
  update(0);
  expect(layers).toHaveLength(1);
  expect(layers[0]).toMatchObject({ key: 'surface-return', frame: undefined, visible: true });
  update(12, 1, 0, 1);
  expect(layers[0].visible).toBe(false);
});
