import { trails } from '@/config/trails';
import { Clamp } from './math';
import { surfaceShaders } from '@/config/surfaceShaders';
import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import { circumference, landings } from '@/systems/exploration/survey';
import { depth, gravityAt } from '@/systems/exploration/forces';
import { terrain } from '@/systems/exploration/terrain';
import { relief } from './relief';
import { rgb as channels } from './climate';
import { wonderLight } from '@/config/surfaceLighting';
import { runtimePerformanceBudget } from '@/systems/RuntimePerformanceBudget';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { withCanvasTexture } from '@/utils/generatedTexture';
import type { Light } from './light';

// One periodic height texture covers the whole world.
const tileWidth = 2048;
const spacing = circumference / tileWidth;
// Store height in RG (8 units per coarse step, 1/32 per fine step).
// The two rows carry the west and east horizon respectively in B.
// A shadow query at any hour then costs one lookup, including on mobile.
export function packSkyline(world: Surface, heightsOnly: boolean, data: Uint8ClampedArray) {
  const heights = Float32Array.from({ length: tileWidth }, (_, i) => terrain(world, i * spacing));
  for (let i = 0; i < tileWidth; i++) {
    const y = heights[i];
    const packed = Math.round((1024 + y) * 32);
    for (let side = -1; side <= 1; side += 2) {
      const j = (i + (side < 0 ? 0 : tileWidth)) * 4;
      data[j] = packed >> 8;
      data[j + 1] = packed & 255;
      data[j + 3] = 255;
      if (heightsOnly) continue;
      let slope = 0;
      for (let distance = spacing; distance < 820; distance += spacing) {
        const x = (i + (side * distance) / spacing + tileWidth) % tileWidth;
        slope = Math.max(slope, (heights[x] - y) / distance);
      }
      data[j + 2] = slope * 255;
    }
  }
}

function skyline(scene: Phaser.Scene, world: Surface, heightsOnly: boolean) {
  return withCanvasTexture(scene, 'surface-ground', tileWidth, 2, (ctx) => {
    const row = ctx.createImageData(tileWidth, 2);
    packSkyline(world, heightsOnly, row.data);
    ctx.putImageData(row, 0, 0);
  });
}

// The inversion route projects the same height field above the pilot.
export function rockFace(scene: Phaser.Scene, rover: Rover, overlay = false) {
  const { world } = rover;
  const { material, cuts, pitch, vein } = world.strata;
  const rgb = Phaser.Display.Color.IntegerToRGB(world.rock);
  // What the light of a living wonder adds to the rock.
  const cast = channels(wonderLight[world.event] ?? 0).map((part) => 0.73 * Math.max(0, part - 0.36));
  const skimming = world.vehicle === 'Skimming';
  const cap = trails[world.event].range[1];
  const macros =
    `#define GROUND_SKIM ${skimming ? '1.0' : '0.0'}\n` +
    `#define GROUND_OVERLAY ${overlay ? '1.0' : '0.0'}\n` +
    `#define GROUND_MAT ${skimming || overlay ? `${material}.0` : 'uWater.z'}\n`;
  const floor = scene.add
    .shader(
      {
        name: 'SurfaceRock',
        fragmentSource: macros + surfaceShaders.ground,
        initialUniforms: { uProfile: 0, uStone: 1, uDome: 2 },
      },
      -2,
      -2,
      1,
      1,
      [skyline(scene, world, skimming || overlay), 'surface-basalt', 'surface-sky-light']
    )
    .setDepth(2)
    .setUniform('uStrip', [spacing / 2, circumference, cuts, pitch])
    .setUniform('uVein', vein)
    .setUniform('uLanding', rover.landing)
    .setUniform('uOverlay', Number(overlay));
  const lamp = [0, 0, 0, 0],
    patch = [0, 0, 0, 0],
    day = [0, 0, 0, 0],
    rock = [0, rgb.g / 255, rgb.b / 255, Number(skimming)],
    water = [0, 0, material, Number(world.event === 'garden')],
    school = [0, 0, 0];
  // A single offscreen pixel warms the shader before the first ford, dune or inversion.
  let cold = true;
  return (left: number, base: number, z: number, light: Light, deploy: number, ceiling?: number) => {
    if (!skimming && material < 0) water[0] = Clamp(depth(world, rover.x) / 480, 0, 1);
    if (ceiling === 0 || (overlay && !water[0] && material !== -2)) {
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
    rock[0] = rgb.r / 255 + light.heat * 0.22 + light.aura.power * cast[0];
    rock[1] = rgb.g / 255 + light.aura.power * cast[1];
    rock[2] = rgb.b / 255 + light.aura.power * cast[2];
    water[1] = rover.wonder.response;
    // Only the trailing side carries foam when the pilot reverses.
    if (skimming) {
      water[0] = light.time ? Math.max(0, rover.direction * rover.lookAhead) * deploy : 0;
      water[1] = light.swell;
      water[3] = world.event === 'suns' ? light.rig[3] : rover.wonder.response;
      // Inverse projection of the youngster in the same frame as the wake.
      school[0] = left + light.school[0] / z;
      school[1] = (light.school[1] - base) / z;
      school[2] = light.school[2];
      floor.setUniform('uSite', light.sites[0]).setUniform('uOtherSite', light.sites[1]);
      floor.setUniform('uSchool', school).setUniform('uIce', light.ice);
    } else if (ceiling) {
      water[2] = 1 + light.restored;
      water[3] = rover.underpass ? 0 : Clamp(-gravityAt(rover.x), 0, 1);
    } else if (material === -3) water[3] = rover.wonder.tide;
    else if (material === -2) water[3] = rover.boosting ? 1 + Math.max(0, rover.y - rover.wheels[1]) : 0;
    else if (material === -1)
      water[3] = Math.max(
        rover.coasting ? Math.min(1, Math.abs(rover.speed) / 80) : 0,
        rover.wonder.chime,
        light.storm
      );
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
        .setUniform('uFilm', material === -2 ? light.surge : light.wetness)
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
    if (world.strata.material >= 0) return land;
    const skin = rockFace(scene, rover, true);
    return (left: number, base: number, z: number, light: Light, deploy: number, mask: number) => {
      const view = land(left, base, z, light, deploy, mask);
      skin(view.left, view.base, view.z, light, deploy);
      return view;
    };
  }
  const draw = rockFace(scene, rover);
  const projection = { left: 0, base: 0, z: 0, deep: false };
  return (left: number, base: number, z: number, light: Light, deploy: number) => {
    draw(left, base, z, light, deploy);
    light.coverGround(Math.min(1, (base + trails[world.event].range[0] * z) / scene.scale.height));
    projection.left = left;
    projection.base = base;
    projection.z = z;
    return projection;
  };
}
