import Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { entranceHull, onHull } from './entranceHull';
import type { LowPass } from './lowPass';

/** Stars on each crescent, and on the ring around the hole. */
const ARC = 13;
const RING = 14;
const SOLID = 0.62;

/** Starlight falls towards the hole, misses, and draws a ship around it. */
export function createEclipseEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const hull = entranceHull(scene, boss);
  const { steady } = hull;
  const stars = Array.from({ length: steady ? 0 : ARC * 2 + RING }, (_, i) => {
    const lane = Math.floor(i / ARC);
    const u = (i % ARC) / (ARC - 1);
    const a = lane > 1 ? ((i - ARC * 2) / RING) * Math.PI * 2 : (lane ? Math.PI : 0) + (u - 0.5) * 2.6;
    const [rx, ry] = lane > 1 ? [9, 9] : [38, 27];
    const image = scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(i % 3 ? 0xa8dcff : 0xffe2c0)
      .setDepth(-4.9)
      .setVisible(false);
    return { image, a, rx, ry, late: ((i * 7) % 10) / 10 };
  });
  let shown = false;
  return {
    destroy() {
      hull.destroy();
      for (const { image } of stars) image.destroy();
    },
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const solid = steady ? 1 : ease((t - 0.42) / 0.3);
      const open = steady ? 1 : ease((t - 0.5) / 0.34);
      const pose = { x: boss.x, y: homeY, scale: size * (0.94 + 0.06 * open), rotation: 0 };
      const tint = mixColor(0x1a2a6a, 0xffffff, steady ? 1 : ease((t - SOLID) / 0.24));
      hull.pose(pose, [0.34 * (1 - open), 0.34 * (1 - open)], tint, steady ? ease(t * 2) : solid);
      for (const { image, a, rx, ry, late } of stars) {
        const fall = ease((t - late * 0.2) / 0.38);
        const far = 1 + 3.4 * (1 - fall);
        // Each one swings round the hole on its way in.
        const turn = a - (1 - fall) * 2.6;
        const [x, y] = onHull(pose, Math.cos(turn) * rx * far, Math.sin(turn) * ry * far);
        const glint = size * (5 + 5 * fall);
        image
          .setVisible(t < 0.98)
          .setPosition(x, y)
          .setRotation(turn)
          .setDisplaySize(glint * (1 + 2 * (1 - fall)), glint)
          .setAlpha(Math.min(1, fall * 3) * (1 - ease((t - SOLID) / 0.3)));
      }
      if (steady || shown || t < SOLID) return;
      shown = true;
      ground.flash(pose.x, pose.y, 0xa8dcff, size * 150, 2.4);
      for (const side of [-1, 1]) effects.createSparkBurst(...onHull(pose, side * 30, 0));
    },
  };
}
