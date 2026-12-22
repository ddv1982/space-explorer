import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { entranceHull, onHull } from './entranceHull';
import type { LowPass } from './lowPass';

/** Radians the ship still has to turn when it first shows. */
const SPIN = Math.PI * 5;
const CUTS = 9;

/** The foundry is still turning it. It throws off chips, slows down, and lets its blades out. */
export function createLatheEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const hull = entranceHull(scene, boss);
  const { steady } = hull;
  let cuts = 0;
  return {
    destroy: hull.destroy,
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const left = steady ? 0 : (1 - Math.min(1, t / 0.86)) ** 2.4;
      const rise = steady ? 1 : ease(t / 0.7);
      const open = steady ? 1 : ease((t - 0.42) / 0.4);
      const pose = {
        x: boss.x,
        y: homeY + (1 - rise) * size * 10,
        scale: size * (0.34 + 0.66 * rise),
        rotation: -SPIN * left,
      };
      // Hot from the lathe, it cools as it slows.
      const tint = mixColor(0xff8a3a, 0xffffff, steady ? 1 : ease((t - 0.3) / 0.5));
      hull.pose(pose, [0.9 * (1 - open), -0.9 * (1 - open)], tint, ease(t / (steady ? 0.5 : 0.1)));
      if (steady || cuts >= CUTS || t < 0.08 + cuts * 0.07) return;
      const [x, y] = onHull({ ...pose, rotation: cuts * 2.4 }, 34, 0);
      cuts++;
      effects.createSparkBurst(x, y);
      ground.flash(x, y, 0xffa040, size * 44, 1.3);
      if (cuts === CUTS) ground.flash(pose.x, pose.y, 0xff6a86, size * 120, 2);
    },
  };
}
