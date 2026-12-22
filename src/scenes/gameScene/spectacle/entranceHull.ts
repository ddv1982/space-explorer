import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import { poseWing } from '@/entities/enemies/boss/hull';
import { getBackgroundMotion } from '@/config/motionSettings';
import { prefersReducedMotion } from '@/utils/device';

interface HullPose {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

/** A ship on its way in: both wings and the core, drawn below the fight until the boss takes over. */
export function entranceHull(scene: Phaser.Scene, boss: Boss) {
  const { joints } = boss.capital!;
  const [drive, battery, core] = [1, 2, 0].map((frame) =>
    scene.add
      .image(0, 0, boss.texture.key, String(frame))
      .setDepth(frame ? -4.99 : -5)
      .setVisible(false)
  );
  return {
    steady: prefersReducedMotion() || getBackgroundMotion() === 'still',
    /** Folds are angles about each wing's joint, drive wing first. A positive fold tucks the wing in. */
    pose(pose: HullPose, folds: readonly [number, number], tint: number, alpha: number) {
      for (const part of [drive, battery, core]) part.setVisible(true).setTint(tint).setAlpha(alpha);
      core.setPosition(pose.x, pose.y).setScale(pose.scale).setRotation(pose.rotation);
      poseWing(drive, pose, joints[0], -folds[0]);
      poseWing(battery, pose, joints[1], folds[1]);
    },
    destroy() {
      for (const part of [drive, battery, core]) part.destroy();
    },
  };
}

/** Where a point of the model lies on screen. */
export function onHull({ x, y, scale, rotation }: HullPose, px: number, py: number) {
  const c = Math.cos(rotation) * scale;
  const s = Math.sin(rotation) * scale;
  return [x + px * c - py * s, y + px * s + py * c] as const;
}
