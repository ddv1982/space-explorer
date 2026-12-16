import { surfaceShaders } from '@/config/surfaceShaders';
import Phaser from 'phaser';
import { surfaces, type Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import { circumference, landings, offsetTo } from '@/systems/exploration/survey';
import { scenery, terrain } from '@/systems/exploration/terrain';
import { relief } from './relief';
import { runtimePerformanceBudget } from '@/systems/RuntimePerformanceBudget';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { withCanvasTexture } from '@/utils/generatedTexture';
import type { Light } from './light';

// One periodic height texture covers the whole world.
const tileWidth = 2048;
const spacing = circumference / tileWidth;
// Pack height and the steepest angle to the horizon on either side into a strip.
// A shadow query at any hour then costs one lookup, including on mobile.
function skyline(scene: Phaser.Scene, world: Surface) {
  return withCanvasTexture(scene, 'surface-ground', tileWidth, 1, (ctx) => {
    const row = ctx.createImageData(tileWidth, 1);
    const heights = Float32Array.from({ length: tileWidth }, (_, i) => terrain(world, i * spacing));
    for (let i = 0; i < tileWidth; i++) {
      const y = heights[i];
      row.data[i * 4] = 128 + y;
      for (const side of [-1, 1]) {
        let slope = 0;
        for (let distance = spacing; distance < 820; distance += spacing) {
          const x = (i + (side * distance) / spacing + tileWidth) % tileWidth;
          slope = Math.max(slope, (heights[x] - y) / distance);
        }
        row.data[i * 4 + (side < 0 ? 1 : 2)] = slope * 255;
      }
      row.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(row, 0, 0);
  });
}

// The inversion route projects the same height field above the pilot.
export function rockFace(scene: Phaser.Scene, rover: Rover) {
  const { world } = rover;
  const rgb = Phaser.Display.Color.IntegerToRGB(world.rock);
  const skimming = world.vehicle === 'Skimming';
  const floor = scene.add
    .shader(
      {
        name: 'SurfaceRock',
        fragmentSource: surfaceShaders.ground,
        initialUniforms: { uProfile: 0, uStone: 1, uSky: 2, uFront: 3 },
      },
      0,
      0,
      1,
      1,
      [skyline(scene, world), 'surface-basalt', 'surface-basalt', 'surface-basalt']
    )
    .setDepth(2)
    .setUniform('uStrip', [spacing / 2, circumference]);
  const lamp = [0, 0, 0, 0],
    patch = [0, 0, 0, 0],
    day = [0, 0, 0, 0],
    rock = [0, rgb.g / 255, rgb.b / 255, 0];
  return (left: number, base: number, z: number, light: Light, deploy: number, ceiling?: number) => {
    if (ceiling === 0) {
      floor.setVisible(false);
      return;
    }
    const { width: w, height: h } = scene.scale;
    const top = base - 128 * z;
    const span = w / z;
    day[0] = light.sun;
    day[1] = light.angle;
    day[2] = light.day;
    day[3] = light.dusk;
    if (skimming) {
      floor.textures[2] = light.paintings[0];
      floor.textures[3] = light.paintings[2];
      floor.setUniform('uBlend', light.blend);
    }
    rock[0] = rgb.r / 255 + light.heat * 0.22;
    rock[3] = skimming ? (light.detail ? 1 : 0.5) : 0;
    lamp[0] = rover.x;
    lamp[1] = rover.direction;
    lamp[2] = base / h;
    lamp[3] = deploy * (0.88 - 0.68 * light.day);
    patch[0] = span;
    patch[1] = (h - top) / z;
    patch[2] = left;
    patch[3] = -128;
    floor.setVisible(top < h);
    if (top < h)
      floor
        .setPosition(w / 2, ceiling ? (h - top) / 2 - (1 - ceiling) * h : (h + top) / 2)
        .setScale(w, ceiling ? top - h : h - top)
        .setUniform('uPatch', patch)
        .setUniform('uTime', light.time)
        .setUniform('uShade', light.shade)
        .setUniform(
          'uWake',
          skimming && light.time ? deploy * Math.min(1, Math.abs(rover.speed) / rover.cruiseSpeed) : 0
        )
        .setUniform('uDay', day)
        .setUniform('uRock', rock)
        .setUniform('uLamp', lamp)
        .setUniform('uView', light.view);
  };
}
export function ground(scene: Phaser.Scene, rover: Rover, sites: number[]) {
  const { world } = rover;
  const skimming = world.vehicle === 'Skimming';

  const pads = [...sites, ...landings];
  const plants = scenery(world);
  if (!skimming && getVisualQualityProfile().tier !== 'low' && runtimePerformanceBudget.pressure < 3) {
    return relief(scene, rover, plants, pads);
  }
  const draw = rockFace(scene, rover);
  const projection = { left: 0, base: 0, z: 0 };
  let lastWidth = 0,
    lastDay = NaN;
  const tile = surfaces.indexOf(world);
  const props = plants.map(({ x, size }) => {
    const support = terrain(world, x);
    const sprite = scene.add
      .image(0, 0, 'surface-scenery', tile)
      .setOrigin(0.5, skimming ? 0.75 : 0.91)
      .setDepth(0)
      .setTint(0xb7cbe3);
    return { sprite, x, y: support, size, weight: 0.7 + 0.3 * Math.sin(x) };
  });
  return (left: number, base: number, z: number, light: Light, deploy: number) => {
    draw(left, base, z, light, deploy);
    light.coverGround(Math.min(1, (base + 130 * z) / scene.scale.height));
    if (
      projection.left === left &&
      projection.base === base &&
      projection.z === z &&
      lastWidth === scene.scale.width &&
      lastDay === light.day &&
      !light.breeze
    )
      return projection;
    lastWidth = scene.scale.width;
    lastDay = light.day;
    const span = scene.scale.width / z;
    for (const { sprite, x, y, size, weight } of props) {
      const offset = offsetTo(left, x);
      sprite.setVisible(offset >= -size && offset <= span + size);
      if (sprite.visible)
        sprite
          .setAlpha((0.38 + 0.44 * light.day) * Phaser.Math.SmoothStep(Math.abs(offsetTo(rover.x, x)), 28, 150))
          .setPosition(offset * z, base - y * z)
          .setRotation(light.breeze * weight)
          .setDisplaySize(size * z, size * z);
    }
    projection.left = left;
    projection.base = base;
    projection.z = z;
    return projection;
  };
}
