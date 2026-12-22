import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import { poseWing } from '@/entities/enemies/boss/hull';
import { getBackgroundMotion } from '@/config/motionSettings';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { prefersReducedMotion } from '@/utils/device';
import type { LowPass } from './lowPass';

/** The boss climbs out of the ground flown over: molten and folded, then cooling as its wings open. */
export function createRiseEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const { joints } = boss.capital!;
  const colour = 0xff7a2a;
  const steady = prefersReducedMotion() || getBackgroundMotion() === 'still';
  const parts = [1, 2, 0].map((frame) =>
    scene.add
      .image(0, 0, boss.texture.key, String(frame))
      .setDepth(frame ? -5.01 : -5)
      .setVisible(false)
  );
  let beat = 0;
  return {
    destroy() {
      for (const part of parts) part.destroy();
    },
    draw(t: number, homeY: number) {
      const rise = steady ? 1 : ease(t / 0.86);
      const open = steady ? 1 : ease((t - 0.42) / 0.5);
      const cool = steady ? 1 : ease((t - 0.3) / 0.62);
      const scale = boss.hullScale * (0.34 + 0.66 * rise);
      const y = homeY + (1 - rise) * boss.hullScale * 14;
      const pose = { x: boss.x, y, scale, rotation: 0 };
      const tint = mixColor(0xff5a20, 0xffffff, cool);
      const alpha = steady ? ease(t * 2) : ease(t / 0.14);
      for (const [i, part] of parts.entries()) {
        part.setVisible(true).setTint(tint).setAlpha(alpha);
        if (i === 2) part.setPosition(pose.x, y).setScale(scale);
        else poseWing(part, pose, joints[i], (i ? -1 : 1) * (1 - open) * 0.95);
      }
      if (steady) return;
      // The lake swells as the hull breaks the surface, then drains behind it.
      ground.flood(
        boss.x,
        homeY + boss.hullScale * 6,
        boss.hullScale * 62,
        0.24 * ease(t / 0.2) * (1 - ease((t - 0.5) / 0.5))
      );
      if (t * 13 < beat) return;
      beat++;
      const side = beat % 2 ? 1 : -1;
      const x = boss.x + side * scale * (6 + ((beat * 7) % 22));
      ground.flash(x, y, colour, boss.hullScale * 60, 1.8);
      if (t < 0.7) effects.createSparkBurst(x, y + scale * 14);
      if (t < 0.45 && beat % 2) effects.trailDamagedHull(x, y + scale * 8);
    },
  };
}
