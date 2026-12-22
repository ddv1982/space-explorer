import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { entranceHull, onHull } from './entranceHull';
import type { LowPass } from './lowPass';

/** The drill comes through here, then the whole ship is out by here. */
const BREACH = 0.16;
const OUT = 0.52;

/** The garden bursts open. A drill comes up through it, and the ship behind the drill turns to face the pilot. */
export function createDrillEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const hull = entranceHull(scene, boss);
  const { steady } = hull;
  let beat = 0;
  let broken = false;
  return {
    destroy: hull.destroy,
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const rise = steady ? 1 : ease((t - BREACH * 0.6) / (OUT - BREACH * 0.6));
      const turn = steady ? 1 : ease((t - 0.44) / 0.4);
      const open = steady ? 1 : ease((t - 0.7) / 0.26);
      const shake = steady ? 0 : Math.sin(t * 190) * (1 - ease((t - 0.3) / 0.3));
      const pose = {
        x: boss.x + shake * size * 1.2,
        y: homeY + (1 - rise) * size * 30,
        scale: size * (0.3 + 0.7 * rise),
        rotation: Math.PI * (1 - turn) + shake * 0.02,
      };
      const tint = mixColor(0x3a2a18, 0xffffff, rise);
      hull.pose(
        pose,
        [0.3 * (1 - open), 0.3 * (1 - open)],
        tint,
        ease((t - (steady ? 0 : BREACH * 0.6)) / (steady ? 0.5 : 0.08))
      );
      if (steady) return;
      const [tipX, tipY] = onHull(pose, 0, 28);
      if (!broken && t > BREACH) {
        broken = true;
        ground.crash(boss.x, homeY + size * 20, size);
        effects.createExplosion(tipX, tipY, 1.6);
      }
      if (t > 0.72 || t * 17 < beat) return;
      beat++;
      const side = beat % 2 ? 1 : -1;
      ground.flash(tipX, tipY, 0xffb24a, size * 56, 1.6);
      effects.createSparkBurst(tipX + side * size * 4, tipY);
      if (t < OUT) effects.trailDamagedHull(boss.x + side * size * (8 + ((beat * 11) % 24)), homeY + size * 26);
    },
  };
}
