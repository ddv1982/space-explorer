import { Clamp } from './math';
import { surfaceShaders } from '@/config/surfaceShaders';
import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import { circumference, landings } from '@/systems/exploration/survey';
import { depth } from '@/systems/exploration/forces';
import { terrain } from '@/systems/exploration/terrain';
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
function skyline(scene: Phaser.Scene, world: Surface, heightsOnly: boolean) {
  return withCanvasTexture(scene, 'surface-ground', tileWidth, 1, (ctx) => {
    const row = ctx.createImageData(tileWidth, 1);
    const heights = Float32Array.from({ length: tileWidth }, (_, i) => terrain(world, i * spacing));
    for (let i = 0; i < tileWidth; i++) {
      const y = heights[i];
      row.data[i * 4] = 128 + y;
      row.data[i * 4 + 3] = 255;
      if (heightsOnly) continue;
      for (const side of [-1, 1]) {
        let slope = 0;
        for (let distance = spacing; distance < 820; distance += spacing) {
          const x = (i + (side * distance) / spacing + tileWidth) % tileWidth;
          slope = Math.max(slope, (heights[x] - y) / distance);
        }
        row.data[i * 4 + (side < 0 ? 1 : 2)] = slope * 255;
      }
    }
    ctx.putImageData(row, 0, 0);
  });
}

// The inversion route projects the same height field above the pilot.
export function rockFace(scene: Phaser.Scene, rover: Rover, overlay = false) {
  const { world } = rover;
  const sand = world.event === 'beacon';
  const glass = world.event === 'embers';
  const falls = world.event === 'shoal';
  const rgb = Phaser.Display.Color.IntegerToRGB(world.rock);
  const skimming = world.vehicle === 'Skimming';
  const cap = sand ? 208 : skimming ? 152 : 128;
  const floor = scene.add
    .shader(
      {
        name: 'SurfaceRock',
        fragmentSource: surfaceShaders.ground,
        initialUniforms: { uProfile: 0, uStone: 1, uDome: 2 },
      },
      -2,
      -2,
      1,
      1,
      [skyline(scene, world, skimming || overlay), 'surface-basalt', 'surface-sky-light']
    )
    .setDepth(2)
    .setUniform('uStrip', [spacing / 2, circumference])
    .setUniform('uLanding', rover.landing)
    .setUniform('uOverlay', Number(overlay));
  const lamp = [0, 0, 0, 0],
    patch = [0, 0, 0, 0],
    day = [0, 0, 0, 0],
    rock = [0, rgb.g / 255, rgb.b / 255, Number(skimming)],
    water = [0, 0, world.event === 'nursery' ? -1 : Number(world.event === 'leviathan'), 0];
  // A single offscreen pixel warms the shader before the first ford, dune or inversion.
  let cold = true;
  return (left: number, base: number, z: number, light: Light, deploy: number, ceiling?: number) => {
    if (sand || glass || falls) water[0] = Clamp(depth(world, rover.x) / 480, 0, 1);
    if (ceiling === 0 || (overlay && !water[0])) {
      floor.setVisible(cold);
      cold = false;
      return;
    }
    const { width: w, height: h } = scene.scale;
    const top = base - cap * z;
    const span = w / z;
    day[0] = light.sun;
    day[1] = light.angle;
    day[2] = light.day;
    day[3] = light.dusk;
    rock[0] = rgb.r / 255 + light.heat * 0.22;
    if (sand || glass || falls) {
      water[1] = rover.wonder.response;
      water[2] = sand ? -1 : glass ? -2 : -3;
    }
    if (ceiling) water[2] = 1 + light.restored;
    // Only the trailing side carries foam when the pilot reverses.
    if (skimming) {
      water[0] = light.time ? Math.max(0, rover.direction * rover.lookAhead) * deploy : 0;
      water[1] = light.swell;
      water[3] = rover.wonder.response;
    }
    lamp[0] = rover.x;
    lamp[1] = rover.direction;
    lamp[2] = (h - top) / h;
    lamp[3] = (ceiling || !rover.inverted ? deploy : 0) * (0.88 - 0.68 * light.day);
    patch[0] = span;
    patch[1] = (h - top) / z;
    patch[2] = left;
    patch[3] = -cap;
    floor.setVisible(cold || top < h);
    cold = false;
    if (top < h)
      floor
        .setPosition(w / 2, ceiling ? (h - top) / 2 - (1 - ceiling) * h : (h + top) / 2)
        .setScale(w, ceiling ? top - h : h - top)
        .setUniform('uPatch', patch)
        .setUniform('uWave', rover.wonder.wave)
        .setUniform('uTime', light.time)
        .setUniform('uShade', light.shade)
        .setUniform('uWater', water)
        .setUniform('uDay', day)
        .setUniform('uRock', rock)
        .setUniform('uLamp', lamp)
        .setUniform('uView', light.view);
  };
}
export function ground(scene: Phaser.Scene, rover: Rover, sites: number[]) {
  const { world } = rover;
  if (
    world.vehicle !== 'Skimming' &&
    getVisualQualityProfile().tier !== 'low' &&
    runtimePerformanceBudget.pressure < 3
  ) {
    const land = relief(scene, rover, [...sites, ...landings]);
    if (world.event !== 'beacon' && world.event !== 'embers' && world.event !== 'shoal') return land;
    const skin = rockFace(scene, rover, true);
    return (left: number, base: number, z: number, light: Light, deploy: number, mask: number) => {
      const view = land(left, base, z, light, deploy, mask);
      skin(view.left, view.base, view.z, light, deploy);
      return view;
    };
  }
  const draw = rockFace(scene, rover);
  const projection = { left: 0, base: 0, z: 0 };
  return (left: number, base: number, z: number, light: Light, deploy: number) => {
    draw(left, base, z, light, deploy);
    light.coverGround(Math.min(1, (base + 130 * z) / scene.scale.height));
    projection.left = left;
    projection.base = base;
    projection.z = z;
    return projection;
  };
}
