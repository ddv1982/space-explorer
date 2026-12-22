import Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import { poseWing } from '@/entities/enemies/boss/hull';
import { getBackgroundMotion } from '@/config/motionSettings';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { prefersReducedMotion } from '@/utils/device';
import type { LowPass } from './lowPass';

/** Where the lamps sit on the hull, in model units, nose down. */
const EYES = [-7, 7] as const;
const EYE_Y = 20.5;

/** Two eyes open among the crystals. Then the shape around them moves. */
export function createStalkEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const { joints } = boss.capital!;
  const colour = 0xff6ad4;
  const steady = prefersReducedMotion() || getBackgroundMotion() === 'still';
  const parts = [1, 2, 0].map((frame) =>
    scene.add
      .image(0, 0, boss.texture.key, String(frame))
      .setDepth(frame ? -4.99 : -5)
      .setVisible(false)
  );
  const eyes = EYES.map(() =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(colour)
      .setDepth(-4.9)
      .setVisible(false)
  );
  let struck = false;
  let lit = false;
  return {
    destroy() {
      for (const image of [...parts, ...eyes]) image.destroy();
    },
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const wake = steady ? 1 : ease((t - 0.36) / 0.4);
      const strike = steady ? 1 : ease((t - 0.7) / 0.16);
      // It rocks from side to side to judge the distance, as a mantis does.
      const sway = steady ? 0 : Math.sin(t * 19) * (1 - strike) * ease((t - 0.22) / 0.2);
      const scale = size * (0.8 + 0.2 * wake + 0.06 * Math.sin(Math.PI * strike));
      const pose = {
        x: boss.x + sway * size * 4,
        y: homeY - (1 - wake) * size * 8,
        scale,
        rotation: sway * 0.06,
      };
      const tint = mixColor(0x0b1622, 0xffffff, wake);
      const alpha = steady ? ease(t * 2) : 0.2 * ease(t / 0.2) + 0.8 * wake;
      for (const [i, part] of parts.entries()) {
        part.setVisible(true).setTint(tint).setAlpha(alpha);
        if (i === 2) part.setPosition(pose.x, pose.y).setScale(scale).setRotation(pose.rotation);
        else poseWing(part, pose, joints[i], (i ? -1 : 1) * (1 - strike) * -0.42);
      }
      // One slow blink before it comes.
      const blink = steady ? 1 : ease((t - 0.04) / 0.08) * (1 - Math.exp(-(((t - 0.29) / 0.022) ** 2)));
      const c = Math.cos(pose.rotation);
      const s = Math.sin(pose.rotation);
      for (const [i, eye] of eyes.entries())
        eye
          .setVisible(blink > 0.02)
          .setPosition(pose.x + (EYES[i] * c - EYE_Y * s) * scale, pose.y + (EYES[i] * s + EYE_Y * c) * scale)
          .setDisplaySize(size * 17, size * (2 + 20 * blink))
          .setAlpha(blink * (1 - 0.7 * wake));
      if (steady) return;
      if (!lit && t > 0.08) {
        lit = true;
        ground.flash(pose.x, pose.y + EYE_Y * scale, colour, size * 70, 0.8);
      }
      if (struck || strike < 0.3) return;
      struck = true;
      ground.flash(pose.x, pose.y, 0x8affea, size * 130, 2);
      for (const side of [-1, 1]) effects.createSparkBurst(pose.x + side * size * 34, pose.y + size * 16);
    },
  };
}
