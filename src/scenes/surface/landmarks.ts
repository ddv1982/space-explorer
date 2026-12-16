import { surfaceShaders } from '@/config/surfaceShaders';
import { trails } from '@/config/trails';
import { site } from '@/config/discoveries';
import Phaser from 'phaser';
import { offsetTo } from '@/systems/exploration/survey';
import type { Surface } from '@/config/surfaces';
import { terrain, siteSizes } from '@/systems/exploration/terrain';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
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
  const { r, g, b } = Phaser.Display.Color.IntegerToRGB(world.rock);
  const sites = points.map((x, i) => {
    const frame = landmarkFrame(world, i);
    const [baseline, width] = bounds[frame];
    const size = siteSizes[i],
      foot = 1 - baseline / 320;
    const art = scene.add
      .shader(
        { name: 'SurfaceSite', fragmentSource: surfaceShaders.landmark, initialUniforms: { uArt: 0, uStone: 1 } },
        0,
        0,
        1,
        1,
        [frame < 6 ? 'surface-relics' : 'surface-monuments', 'surface-basalt']
      )
      .setDepth(2.1)
      .setUniform('uCell', [frame % 3, 1 - Math.floor((frame % 6) / 3), foot, size])
      .setUniform('uSoil', [r / 255, g / 255, b / 255, (width * size) / 640]);
    const glow = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
    return { art, glow, x, y: terrain(world, x), size, foot, light: [0, 0, 0, 0], beam: [0, 0, 0, 0] };
  });
  return (left: number, base: number, z: number, sky: Light, lamp: Headlight, mask: number, inside: boolean) => {
    const width = scene.scale.width;
    sites.forEach(({ art, glow, x, y, size, foot, light, beam }, i) => {
      const px = offsetTo(left, x) * z,
        py = base - y * z,
        span = size * z;
      const mineral = i === site.sampleA || i === site.sampleB;
      const visible = !inside && px > -span * 0.5 && px < width + span * 0.5;
      art.setVisible(visible);
      glow.setVisible(visible);
      if (!visible) return;
      const done = !!(mask & (1 << i));
      light[0] = sky.day * sky.shade;
      light[1] = sky.dusk;
      light[2] = sky.sun - 0.5;
      light[3] = Number(done);
      beam[0] = (px - lamp.x) / z;
      beam[1] = (lamp.y - py) / z;
      beam[2] = lamp.direction;
      beam[3] = lamp.power;
      art
        .setPosition(px, py - (0.5 - foot) * span)
        .setScale(span)
        .setUniform('uLight', light)
        .setUniform('uLamp', beam);
      glow
        .setPosition(px, py - span * 0.43)
        .setTint(mineral ? 0xffc478 : world.colour)
        .setDisplaySize(span * 0.5, span * 0.5)
        .setAlpha(mineral ? (done ? 0 : 0.38) : (done ? 0.3 : 0.1) * (1 - sky.day * 0.75));
    });
  };
}
