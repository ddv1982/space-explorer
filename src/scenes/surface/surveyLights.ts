import type Phaser from 'phaser';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { offsetTo } from '@/systems/exploration/survey';
import { terrain } from '@/systems/exploration/terrain';
import { site, flags } from '@/config/discoveries';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import type { Light } from './light';

// Reuse the same emitters for headlight glints, a held scan and fork lights. No screen-sized render texture or camera post effect.
export function surveyLights(scene: Phaser.Scene, tools: SurveyTools, points: number[]) {
  const { journey } = tools;
  const { rover, plan } = journey;
  const { world } = rover;
  const ink = scene.add.graphics().setDepth(4);
  const gleams = [...points, ...plan.forks].map((x, i) => ({
    x,
    y: terrain(world, x),
    sprite: scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setDepth(4.2)
      .setBlendMode(1)
      .setTint(i === site.sampleA || i === site.sampleB ? 0xffc478 : world.colour)
      .setVisible(false),
  }));
  // The seam follows fixed terrain. Compute its shape once per mineral.
  const veins = [site.sampleA, site.sampleB].map((i) =>
    [-1, 1].map((side) =>
      Array.from({ length: 13 }, (_, k) => {
        const n = k + 1,
          dx = n * side * 9;
        return { dx, y: terrain(world, points[i] + dx) - 14 - 2 * n - 8 * Math.sin(n * 2 + i), alpha: 1 - n / 14 };
      })
    )
  );
  let drawn = false;
  return (left: number, base: number, z: number, light: Light, mask: number, deploy: number) => {
    const power = Math.sin(tools.sweep * Math.PI);
    if (drawn) {
      ink.clear();
      drawn = false;
    }
    const width = scene.scale.width;
    for (let i = 0; i < gleams.length; i++) {
      const { x, y, sprite } = gleams[i];
      const dx = offsetTo(rover.x, x),
        px = offsetTo(left, x) * z;
      const near = Math.max(0, 1 - Math.abs(dx) / tools.range);
      const mineral = i === site.sampleA || i === site.sampleB;
      const lamp = dx * rover.direction > 0 ? Math.max(0, 1 - Math.abs(dx) / 240) : 0;
      const lost = !(mask & (i >= points.length ? flags.wonder : 1 << i));
      const energy = power * near + (lost ? 0.14 * near : 0) + (mineral ? lamp * 0.62 : 0);
      const show =
        !light.inside && !journey.onTrail && energy > 0.01 && px > -100 * z && px < width + 100 * z && deploy === 1;
      sprite.setVisible(show);
      if (!show) continue;
      const py = base - y * z;
      sprite
        .setPosition(px, py - 18 * z)
        .setAlpha(Math.min(1, energy))
        .setDisplaySize(116 * z, 55 * z);
      if (!mineral || power < 0.01) continue;
      drawn = true;
      for (const line of veins[i - site.sampleA]) {
        let ax = px,
          ay = py;
        for (const node of line) {
          const bx = px + node.dx * z,
            by = base - node.y * z;
          ink.lineStyle(2 * z, world.colour, power * node.alpha).lineBetween(ax, ay, bx, by);
          ax = bx;
          ay = by;
        }
      }
    }
  };
}
