import type Phaser from 'phaser';
import { combatWidth, flightInset, movementBuffer } from './flightFrame';

function bounds(left: number, top: number, width: number, height: number) {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  };
}

export function getViewportLayout(scene: Phaser.Scene) {
  const view = scene.scale.getViewPort();
  return bounds(view.x, view.y, view.width, view.height);
}

/** Zero-based world coordinates, independent of how much sky the camera reveals. */
export function getCombatBounds(scene: Phaser.Scene) {
  const view = scene.scale.getViewPort();
  return bounds(0, 0, combatWidth(view), view.height);
}

export function getPlayerSpawnPoint(scene: Phaser.Scene) {
  const field = getCombatBounds(scene);
  return { x: field.centerX, y: field.bottom - 80 };
}

/** World space for piloting and hazards. On panoramic displays the left limit can be negative. */
export function getMovementBounds(scene: Phaser.Scene) {
  const view = scene.scale.getViewPort();
  const width = combatWidth(view);
  const buffer = movementBuffer(view, width);
  return bounds(-buffer, 0, width + 2 * buffer, view.height);
}

/** Fixed UI and pointer hit areas are in screen coordinates. */
export function getHudBounds(scene: Phaser.Scene) {
  const view = scene.scale.getViewPort();
  return bounds(view.x + flightInset(view), view.y, combatWidth(view), view.height);
}

export function stereoPan(scene: Phaser.Scene, x: number): number {
  const width = combatWidth(scene.scale.getViewPort());
  return width > 0 ? Math.min(1, Math.max(-1, (x / width) * 2 - 1)) * 0.7 : 0;
}

export function centerHorizontally(layout: Pick<ReturnType<typeof bounds>, 'left' | 'width'>, width: number): number {
  return layout.left + (layout.width - width) / 2;
}
