import { surfaceShaders } from '@/config/surfaceShaders';
import { bounds, trails } from '@/config/trails';
import { air } from '@/config/surfaceLighting';
import Phaser from 'phaser';
import { tinted } from '@/utils/colorUtils';
import { offsetTo } from '@/systems/exploration/survey';
import type { Surface } from '@/config/surfaces';
import { terrain, siteSizes } from '@/systems/exploration/terrain';
import { warmShader } from '@/utils/warmShader';
import type { Light } from './light';
import type { Headlight } from './vehicle';

export function landmarks(scene: Phaser.Scene, world: Surface, points: number[]) {
  const { landmark: i, relics } = trails[world.event];
  if (i === undefined) return;
  const x = points[i];
  const y = terrain(world, x);
  const draw = groundedArt(scene, world, relics[i], siteSizes[i]);
  return (left: number, base: number, z: number, sky: Light, lamp: Headlight, mask: number) => {
    // Set back from the wheel tracks, and sunk into the soil.
    draw(offsetTo(left, x) * z, base - (y + 2) * z, z, sky, lamp, Number(!!(mask & (1 << i))), 1);
  };
}

// A shared light and footing pass for architecture and playable trail objects.
// A crystal occupies a single texture. Journal illustrations use 3 × 2 sheets.
export function groundedArt(
  scene: Phaser.Scene,
  world: Surface,
  frame: number | 'crystal',
  size: number,
  tint = [1, 1, 1]
) {
  const night = Phaser.Display.Color.IntegerToColor(tinted(air[world.event][1], 104));
  const crystal = frame === 'crystal';
  const [baseline, width] = crystal ? [0.885, 0.67] : bounds[frame].map((n) => n / 320);
  const foot = 1 - baseline;
  const art = scene.add
    .shader(
      { name: 'SurfaceSite', fragmentSource: surfaceShaders.landmark, initialUniforms: { uArt: 0, uStone: 1 } },
      -2,
      -2,
      1,
      1,
      [crystal ? 'surface-crystal' : frame < 6 ? 'surface-relics' : 'surface-monuments', 'surface-basalt']
    )
    .setDepth(2.1)
    .setUniform('uCell', crystal ? [0, 0, foot, size] : [frame % 3, 1 - Math.floor((frame % 6) / 3), foot, size])
    .setUniform('uTint', tint)
    .setUniform('uNight', [night.redGL, night.greenGL, night.blueGL])
    .setUniform('uFoot', width * size * 0.5);
  // An offscreen pixel prepares the site shader on the first frame.
  const cold = warmShader(scene);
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
    slope = 0,
    spread = 1,
    motion = 0
  ) => {
    const span = size * z;
    const visible = opacity > 0 && px > -span * 0.5 && px < scene.scale.width + span * 0.5;
    art.setVisible(cold() || visible);
    if (!visible) return;
    ground[0] = slope;
    ground[1] = opacity;
    ground[2] = sky.flash;
    // Positive values fade the crystal's footing over its first 12 units
    // of lift. The sail uses a negative value for its lean about the mast.
    ground[3] = crystal ? 1 + Math.min(1, motion / 12) : motion;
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
      .setScale(span * spread, span)
      .setUniform('uGround', ground)
      .setUniform('uLight', light)
      .setUniform('uLamp', beam);
  };
}
