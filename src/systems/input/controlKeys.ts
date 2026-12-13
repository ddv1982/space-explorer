import type Phaser from 'phaser';
import { drawAngledRectPath, NEON } from '../../scenes/shared/neonUiTheme';
import { scaleUiGlowAlpha } from '../../utils/renderingCompat';
import { SPECIAL_GUN_CHARGE } from '../../config/shipSystems';

export const CONTROLS_DEPTH = 1000;
export const PAUSE_BUTTON_SIZE = 44;
const SWAP_HINT_RING_OUTSET = 6;
export interface ControlKey {
  bg: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Graphics;
  hitArea: Phaser.GameObjects.Zone;
}

export function drawPause(key: ControlKey, x: number, y: number, active: boolean) {
  drawKeyFrame(key.bg, x, y, active, 1);
  key.icon.clear();
  key.icon.fillStyle(active ? NEON.ink : 0xe8f9ff, 1);
  key.icon.fillRect(x - 7, y - 8, 4.5, 16);
  key.icon.fillRect(x + 2.5, y - 8, 4.5, 16);
  key.hitArea.setPosition(x, y);
}

/**
 * Two opposed arrows over the charge bar. A special gun out lights the key's edge and bar amber while
 * it drains; on Lance the bar refills cyan, and the key dims until there is enough charge to leave.
 */
export function drawSwap(key: ControlKey, x: number, y: number, active: boolean, charge: number, draining: boolean) {
  const ready = draining || charge >= SPECIAL_GUN_CHARGE.minToLeaveLance;
  const half = PAUSE_BUTTON_SIZE / 2;
  const barColor = draining ? NEON.amber : NEON.cyanBright;

  drawKeyFrame(key.bg, x, y, active, ready ? 1 : 0.55, draining ? NEON.amber : NEON.cyan);
  const barWidth = PAUSE_BUTTON_SIZE - 20;
  key.bg.fillStyle(barColor, 0.25);
  key.bg.fillRect(x - barWidth / 2, y + half - 8, barWidth, 3);
  key.bg.fillStyle(barColor, 0.95);
  key.bg.fillRect(x - barWidth / 2, y + half - 8, barWidth * charge, 3);

  key.icon.clear();
  key.icon.fillStyle(active ? NEON.ink : 0xe8f9ff, ready ? 1 : 0.45);
  key.icon.fillRect(x - 9, y - 6, 12, 3);
  key.icon.fillTriangle(x + 3, y - 10, x + 3, y + 1, x + 10, y - 4.5);
  key.icon.fillRect(x - 3, y + 3, 12, 3);
  key.icon.fillTriangle(x - 3, y - 1, x - 3, y + 10, x - 10, y + 4.5);
  key.hitArea.setPosition(x, y);
}

/** A lit outline just outside the swap key; only its position ever changes. */
export function drawSwapHintRing(ring: Phaser.GameObjects.Graphics, x: number, y: number) {
  const size = PAUSE_BUTTON_SIZE + SWAP_HINT_RING_OUTSET * 2;
  const left = x - size / 2;
  const top = y - size / 2;
  ring.clear();
  drawAngledRectPath(ring, left, top, size, size, 14);
  ring.lineStyle(6, NEON.cyan, scaleUiGlowAlpha(0.3));
  ring.strokePath();
  drawAngledRectPath(ring, left, top, size, size, 14);
  ring.lineStyle(2, NEON.cyanBright, 0.95);
  ring.strokePath();
}
export function createControlKey(scene: Phaser.Scene): ControlKey {
  return {
    bg: scene.add.graphics().setDepth(CONTROLS_DEPTH).setScrollFactor(0),
    icon: scene.add
      .graphics()
      .setDepth(CONTROLS_DEPTH + 1)
      .setScrollFactor(0),
    hitArea: scene.add
      .zone(0, 0, PAUSE_BUTTON_SIZE, PAUSE_BUTTON_SIZE)
      .setOrigin(0.5)
      .setDepth(CONTROLS_DEPTH + 2)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true }),
  };
}

export function setControlKeyVisible(key: ControlKey | null, visible: boolean, interactive: boolean): void {
  key?.bg.setVisible(visible);
  key?.icon.setVisible(visible);
  key?.hitArea.setVisible(visible);
  if (key?.hitArea.input) key.hitArea.input.enabled = interactive;
}

/**
 * Glass key in the shared cut-corner shape; pressing it lights it solid like a primary button. `edge`
 * tints the unpressed outline and glow (the swap key goes amber while a special gun is out).
 */
function drawKeyFrame(
  bg: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  active: boolean,
  alpha: number,
  edge: number = NEON.cyan
): void {
  const half = PAUSE_BUTTON_SIZE / 2;
  bg.clear();
  drawAngledRectPath(bg, x - half - 2, y - half - 2, PAUSE_BUTTON_SIZE + 4, PAUSE_BUTTON_SIZE + 4, 12);
  bg.lineStyle(3, edge, scaleUiGlowAlpha(active ? 0.3 : 0.1) * alpha);
  bg.strokePath();
  drawAngledRectPath(bg, x - half, y - half, PAUSE_BUTTON_SIZE, PAUSE_BUTTON_SIZE, 11);
  bg.fillStyle(active ? NEON.cyan : NEON.panel, active ? 0.95 : 0.7);
  bg.fillPath();
  drawAngledRectPath(bg, x - half, y - half, PAUSE_BUTTON_SIZE, PAUSE_BUTTON_SIZE, 11);
  bg.lineStyle(1.5, active ? NEON.cyanBright : edge, (active ? 1 : 0.75) * alpha);
  bg.strokePath();
}
