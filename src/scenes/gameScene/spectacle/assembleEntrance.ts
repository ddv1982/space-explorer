import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import { poseWing } from '@/entities/enemies/boss/hull';
import { getBackgroundMotion } from '@/config/motionSettings';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { prefersReducedMotion } from '@/utils/device';
import type { LowPass } from './lowPass';

/** Loose plates that ride in with each shield. */
const SCRAP = 10;
/** The moments the two shields lock on. */
const LOCKS = [0.52, 0.74] as const;

/** A bare keep rises from the breach and pulls its shields out of the wreckage, one after the other. */
export function createAssembleEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const { joints } = boss.capital!;
  const steady = prefersReducedMotion() || getBackgroundMotion() === 'still';
  const parts = [1, 2, 0].map((frame) =>
    scene.add
      .image(0, 0, boss.texture.key, String(frame))
      .setDepth(frame ? -4.99 : -5)
      .setVisible(false)
  );
  const scrap = Array.from({ length: steady ? 0 : SCRAP }, (_, i) =>
    scene.add
      .image(0, 0, i % 3 ? 'asteroid-texture' : 'frontier', i % 3 ? String(i % 4) : '1')
      .setTint(0x8a93a6)
      .setDepth(-4.98)
      .setVisible(false)
  );
  let locked = 0;
  return {
    destroy() {
      for (const image of [...parts, ...scrap]) image.destroy();
    },
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const rise = steady ? 1 : ease(t / 0.42);
      // Each shield that lands knocks the whole hull sideways.
      const jolt = steady
        ? 0
        : LOCKS.reduce((sum, at, i) => sum + (t > at ? (i ? -1 : 1) * Math.exp((at - t) * 26) : 0), 0);
      const scale = size * (0.55 + 0.45 * rise);
      const pose = { x: boss.x + jolt * size * 3.4, y: homeY + (1 - rise) * size * 12, scale, rotation: jolt * 0.05 };
      const alpha = ease(t / (steady ? 0.5 : 0.16));
      const [drive, battery, core] = parts;
      core
        .setVisible(true)
        .setAlpha(alpha)
        .setTint(mixColor(0x2a3448, 0xffffff, rise))
        .setPosition(pose.x, pose.y)
        .setScale(scale)
        .setRotation(pose.rotation);
      for (const [i, wing] of [drive, battery].entries()) {
        const side = i ? 1 : -1;
        const away = steady ? 0 : 1 - ease((t - LOCKS[i] + 0.36) / 0.36);
        const pull = away * away;
        poseWing(wing, pose, joints[i], side * pull * 1.5);
        wing.x += side * pull * size * 52;
        wing.y += pull * size * 40;
        wing
          .setVisible(steady || t > LOCKS[i] - 0.36)
          .setAlpha(steady ? alpha : ease((t - LOCKS[i] + 0.36) / 0.1))
          .setTint(mixColor(0xffffff, 0x46536a, pull));
      }
      if (steady) return;
      for (const [i, piece] of scrap.entries()) {
        const wing = i % 2;
        const side = wing ? 1 : -1;
        const at = LOCKS[wing] - 0.03 + (i % 5) * 0.012;
        const away = 1 - ease((t - at + 0.42) / 0.42);
        piece
          .setVisible(t > at - 0.42 && away > 0.01)
          .setAlpha(Math.min(1, (1 - away) * 4))
          .setPosition(
            pose.x + side * size * (31 + away * (30 + ((i * 17) % 40))),
            pose.y + size * (((i * 23) % 50) - 25 + away * (((i * 31) % 90) - 30))
          )
          .setRotation(i * 2.4 + away * 5)
          .setScale(size * (0.1 + ((i * 7) % 5) * 0.03));
      }
      if (locked >= LOCKS.length || t < LOCKS[locked]) return;
      const side = locked ? 1 : -1;
      locked++;
      const x = pose.x + side * size * 18;
      effects.createShieldImpact(x, pose.y);
      for (const y of [-12, 4, 18]) effects.createSparkBurst(x + side * size * 6, pose.y + y * size);
      ground.flash(x, pose.y, 0x8fe8ff, size * 110, 2);
    },
  };
}
