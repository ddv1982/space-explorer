import type Phaser from 'phaser';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { getViewportBounds } from '@/utils/layout';
import { PICKET_PREFERRED_TARGET_TYPES } from './picketTurretConfig';
const TARGET_OFFSCREEN_PADDING = 30;
function isTargetValid(target: EnemyBase, viewport: ReturnType<typeof getViewportBounds>): boolean {
  if (!target.active || target.order?.yielding) {
    return false;
  }

  return (
    target.x > viewport.left - TARGET_OFFSCREEN_PADDING &&
    target.x < viewport.right + TARGET_OFFSCREEN_PADDING &&
    target.y > viewport.top - TARGET_OFFSCREEN_PADDING &&
    target.y < viewport.bottom + TARGET_OFFSCREEN_PADDING
  );
}

export function picketTarget(
  groups: readonly Phaser.Physics.Arcade.Group[],
  viewport: ReturnType<typeof getViewportBounds>,
  mount: { side: number; sprite: { x: number; y: number } },
  time: number
) {
  const { centerX } = viewport;
  let best: EnemyBase | null = null;
  let bestInHalf = false;
  let bestPriority = -1;
  let bestDistanceSq = Number.POSITIVE_INFINITY;

  for (const group of groups) {
    for (const child of group.getChildren()) {
      const enemy = child as EnemyBase;
      if (!isTargetValid(enemy, viewport)) {
        continue;
      }

      const inHalf = mount.side < 0 ? enemy.x <= centerX : enemy.x >= centerX;
      const priority = enemy.seekerUntil > time ? 2 : Number(PICKET_PREFERRED_TARGET_TYPES.has(enemy.enemyType));
      const dx = enemy.x - mount.sprite.x;
      const dy = enemy.y - mount.sprite.y;
      const distanceSq = dx * dx + dy * dy;

      const isBetter =
        best === null ||
        (inHalf && !bestInHalf) ||
        (inHalf === bestInHalf && priority > bestPriority) ||
        (inHalf === bestInHalf && priority === bestPriority && distanceSq < bestDistanceSq);

      if (isBetter) {
        best = enemy;
        bestInHalf = inHalf;
        bestPriority = priority;
        bestDistanceSq = distanceSq;
      }
    }
  }

  return best;
}
