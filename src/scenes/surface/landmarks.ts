import { surfaceShaders } from '@/config/surfaceShaders';
import { trails } from '@/config/trails';
import { site } from '@/config/discoveries';
import Phaser from 'phaser';
import { offsetTo } from '@/systems/exploration/survey';
import type { Surface } from '@/config/surfaces';
import { terrain, siteSizes } from '@/systems/exploration/terrain';
import type { Light } from './light';
import type { Headlight } from './vehicle';

// Baseline and footprint in each 320 px atlas cell, excluding transparent margins.
const bounds = [
  [294, 194],
  [267, 298],
  [288, 307],
  [285, 216],
  [277, 240],
  [290, 278],
  [294, 235],
  [294, 274],
  [295, 235],
  [296, 221],
  [297, 236],
  [297, 198],
];

export function landmarkFrame(world: Surface, i: number) {
  return i < 3 ? trails[world.event].relics[i] : i === site.station ? 1 : i === site.secret ? 2 : i;
}
export function landmarks(scene: Phaser.Scene, world: Surface, points: number[]) {
  const i = trails[world.event].landmark;
  if (i === undefined) return;
  const x = points[i];
  const y = terrain(world, x);
  const draw = groundedArt(scene, world, landmarkFrame(world, i), siteSizes[i]);
  return (left: number, base: number, z: number, sky: Light, lamp: Headlight, mask: number, inside: boolean) => {
    draw(offsetTo(left, x) * z, base - y * z, z, sky, lamp, Number(!!(mask & (1 << i))), inside ? 0 : 1);
  };
}

// A shared light and footing pass for architecture and playable trail objects.
// A crystal occupies a single texture. Journal illustrations use 3 × 2 sheets.
export function groundedArt(scene: Phaser.Scene, world: Surface, frame: number | 'crystal', size: number) {
  const { r, g, b } = Phaser.Display.Color.IntegerToRGB(world.rock);
  const crystal = frame === 'crystal';
  const [baseline, width] = crystal ? [0.885, 0.67] : bounds[frame].map((n) => n / 320);
  const foot = 1 - baseline;
  const art = scene.add
    .shader(
      { name: 'SurfaceSite', fragmentSource: surfaceShaders.landmark, initialUniforms: { uArt: 0, uStone: 1 } },
      0,
      0,
      1,
      1,
      [crystal ? 'surface-crystal' : frame < 6 ? 'surface-relics' : 'surface-monuments', 'surface-basalt']
    )
    .setDepth(2.1)
    .setVisible(false)
    .setUniform('uCell', crystal ? [0, 0, foot, size] : [frame % 3, 1 - Math.floor((frame % 6) / 3), foot, size])
    .setUniform('uSoil', [r / 255, g / 255, b / 255, width * size * 0.5]);
  const light = [0, 0, 0, 0],
    beam = [0, 0, 0, 0],
    ground = [0, 0, 0, Number(crystal)];
  return (
    px: number,
    py: number,
    z: number,
    sky: Light,
    lamp: Headlight,
    charge: number,
    opacity: number,
    slope = 0
  ) => {
    const span = size * z;
    const visible = opacity > 0 && px > -span * 0.5 && px < scene.scale.width + span * 0.5;
    art.setVisible(visible);
    if (!visible) return;
    ground[0] = slope;
    ground[1] = opacity;
    ground[2] = sky.flash;
    light[0] = sky.day * sky.shade;
    light[1] = sky.dusk;
    light[2] = sky.sun - 0.5;
    light[3] = charge;
    beam[0] = (px - lamp.x) / z;
    beam[1] = (lamp.y - py) / z;
    beam[2] = lamp.direction;
    beam[3] = lamp.power;
    art
      .setPosition(px, py - (0.5 - foot) * span)
      .setScale(span)
      .setUniform('uGround', ground)
      .setUniform('uLight', light)
      .setUniform('uLamp', beam);
  };
}
