import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { entranceHull, onHull } from './entranceHull';
import type { LowPass } from './lowPass';

/** The moments the ranks of pipes open a step further. */
const NOTES = [0.3, 0.44, 0.58, 0.72] as const;
const FOLD = 1.15;

/** The Regent rises with its pipes shut like a book. Four notes open it, each with a ring of light. */
export function createChoirEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const hull = entranceHull(scene, boss);
  const { steady } = hull;
  let sung = 0;
  return {
    destroy: hull.destroy,
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const rise = steady ? 1 : ease(t / 0.5);
      // The wings answer each other: left, right, then both together.
      const open = (wing: number) =>
        steady ? 1 : NOTES.reduce((sum, at, i) => sum + (i > 1 || i === wing ? ease((t - at) / 0.1) / 3 : 0), 0);
      const swell = steady ? 0 : NOTES.reduce((sum, at) => sum + (t > at ? Math.exp((at - t) * 22) : 0), 0);
      const pose = {
        x: boss.x,
        y: homeY + (1 - rise) * size * 14,
        scale: size * (0.46 + 0.54 * rise + 0.025 * swell),
        rotation: 0,
      };
      const tint = mixColor(0x2a1c50, 0xffffff, steady ? 1 : Math.min(1, ease(t / 0.8) + 0.25 * swell));
      hull.pose(pose, [FOLD * (1 - open(0)), FOLD * (1 - open(1))], tint, ease(t / (steady ? 0.5 : 0.18)));
      if (steady || sung >= NOTES.length || t < NOTES[sung]) return;
      const sides = sung > 1 ? [-1, 1] : [sung ? 1 : -1];
      sung++;
      ground.flash(pose.x, pose.y, 0xc89aff, size * (60 + sung * 26), 1 + sung * 0.35);
      for (const side of sides) effects.createSparkBurst(...onHull(pose, side * (14 + sung * 6), 14));
    },
  };
}
