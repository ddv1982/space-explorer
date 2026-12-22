import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { entranceHull } from './entranceHull';
import type { LowPass } from './lowPass';

/** When the ship and its picture touch. */
const MEET = 0.5;

/**
 * The sea shows a ship that is not there yet. The ship comes down to meet its picture, they touch, and the
 * picture gets up and flies. Each twin draws its own half of this.
 */
export function createTwinEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const hull = entranceHull(scene, boss);
  const { steady } = hull;
  const partner = boss.twin;
  const image = !!partner && boss.x > partner.x;
  let met = false;
  return {
    destroy: hull.destroy,
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const middle = partner ? (boss.x + partner.x) / 2 : boss.x;
      const near = steady ? 1 : ease(t / MEET);
      const part = steady ? 1 : ease((t - MEET) / 0.36);
      const side = image ? 1 : -1;
      // Water level lies between the two. They close on it from both sides.
      const gap = (1 - near) * size * (image ? 46 : 74) + size * 21 * (1 - part);
      const pose = {
        x: middle + (boss.x - middle) * part,
        y: homeY + size * 24 * (1 - part) + side * gap,
        scale: size * (image ? 0.86 + 0.14 * part : 1.16 - 0.16 * near),
        rotation: image ? Math.PI * (1 - part) : 0,
      };
      const fold = steady ? 0 : 0.5 * (1 - ease((t - 0.56) / 0.3));
      const wet = image ? mixColor(0x2c3f8e, 0xffffff, part) : 0xffffff;
      const alpha = steady ? ease(t * 2) : image ? Math.min(ease(t / 0.18) * 0.62 + part, 1) : ease((t - 0.14) / 0.1);
      hull.pose(pose, [fold, fold], wet, alpha);
      if (steady || met || t < MEET) return;
      met = true;
      if (!image) return;
      const line = homeY + size * 24;
      ground.flash(middle, line, 0xaed8ff, size * 170, 3);
      for (const x of [-26, -9, 9, 26]) effects.createSparkBurst(middle + x * size, line);
    },
  };
}
