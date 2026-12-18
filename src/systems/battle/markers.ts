import type Phaser from 'phaser';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';

// Draw all the short-lived flight cues into the existing tactical overlay.
type Ink = Phaser.GameObjects.Graphics;

/** A dark under-stroke keeps fine guidance readable across clouds and glare. */
export function drawRail(
  ink: Ink,
  x: number,
  y: number,
  endX: number,
  endY: number,
  color: number,
  alpha = 0.84,
  width = 1.5
) {
  return ink
    .lineStyle(width + 2, 0x030a14, alpha)
    .lineBetween(x, y, endX, endY)
    .lineStyle(width, color, alpha)
    .lineBetween(x, y, endX, endY);
}

export function drawShieldCharge(ink: Ink, x: number, y: number, progress: number) {
  ink
    .lineStyle(3, 0x82ffda, 1)
    .beginPath()
    .arc(x, y, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress))
    .strokePath();
  ink
    .lineStyle(2, 0x82ffda, 1)
    .beginPath()
    .moveTo(x - 4, y - 4)
    .lineTo(x + 4, y - 4)
    .lineTo(x + 4, y + 1)
    .lineTo(x, y + 5)
    .lineTo(x - 4, y + 1)
    .closePath()
    .strokePath();
}

export function drawMedicalBeacon(ink: Ink, x: number, y: number) {
  ink
    .fillStyle(0x062335, 0.95)
    .fillCircle(x, y, 8)
    .lineStyle(2.5, 0xa1ffc6, 1)
    .lineBetween(x - 5, y, x + 5, y)
    .lineBetween(x, y - 5, x, y + 5);
}

export function drawWingEdges(ink: Ink, ship: EnemyBase) {
  const dive = ship.enemyType === 'diver';
  const edge = dive ? 9 : 14;
  ink.lineStyle(1.6, dive ? 0xff7789 : 0xffb773, 0.94);
  for (let side = -1; side <= 1; side += 2) {
    const x = ship.x + side * edge;
    ink.lineBetween(x, ship.y - 4, x - side * (dive ? 6 : 3), ship.y + (dive ? 9 : 4));
  }
}
