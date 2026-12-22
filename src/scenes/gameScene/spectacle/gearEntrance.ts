import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import { poseWing } from '@/entities/enemies/boss/hull';
import { getBackgroundMotion } from '@/config/motionSettings';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { prefersReducedMotion } from '@/utils/device';
import type { LowPass } from './lowPass';

/** Ticks the wheel takes before it lets go, and the angle it still has to turn at the first one. */
const TICKS = 7;
const TURN = Math.PI * 1.4;

/** One wheel of the works below was a ship. It ticks to a stop, lifts clear and opens its rims. */
export function createGearEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const { joints } = boss.capital!;
  const steady = prefersReducedMotion() || getBackgroundMotion() === 'still';
  const parts = [1, 2, 0].map((frame) =>
    scene.add
      .image(0, 0, boss.texture.key, String(frame))
      .setDepth(frame ? -4.99 : -5)
      .setVisible(false)
  );
  let tick = 0;
  let opened = false;
  return {
    destroy() {
      for (const part of parts) part.destroy();
    },
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const count = Math.min(TICKS, (t / 0.6) * TICKS);
      // Each tick snaps through the first third of its beat and then holds, as an escapement does.
      const wound = steady ? TICKS : Math.floor(count) + ease((count % 1) * 3);
      const rise = steady ? 1 : ease((t - 0.3) / 0.56);
      const open = steady ? 1 : ease((t - 0.64) / 0.24);
      const rotation = TURN * (1 - Math.min(1, wound / TICKS));
      const scale = size * (0.5 + 0.5 * rise);
      const pose = { x: boss.x, y: homeY + (1 - rise) * size * 10, scale, rotation };
      const tint = mixColor(0x5a4630, 0xffffff, steady ? 1 : ease((t - 0.2) / 0.6));
      const alpha = ease(t / (steady ? 0.5 : 0.12));
      for (const [i, part] of parts.entries()) {
        part.setVisible(true).setTint(tint).setAlpha(alpha);
        if (i === 2) {
          part.setPosition(pose.x, pose.y).setScale(scale).setRotation(rotation);
          continue;
        }
        const inward = (i ? -1 : 1) * (1 - open) * 9 * scale;
        poseWing(part, pose, joints[i], 0);
        part.x += Math.cos(rotation) * inward;
        part.y += Math.sin(rotation) * inward;
      }
      if (steady) return;
      if (Math.floor(count) > tick) {
        tick = Math.floor(count);
        const a = rotation + tick * 2.4;
        const [x, y] = [pose.x + Math.cos(a) * scale * 34, pose.y + Math.sin(a) * scale * 34];
        effects.createSparkBurst(x, y);
        ground.flash(x, y, 0xffc26a, size * 46, 1.5);
      }
      if (open > 0.5 && !opened) {
        opened = true;
        for (const side of [-1, 1]) effects.createSparkBurst(pose.x + side * scale * 20, pose.y);
        ground.flash(pose.x, pose.y, 0xffe0a0, size * 90, 1.8);
      }
    },
  };
}
