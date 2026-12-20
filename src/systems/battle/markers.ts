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
  width = 1.5,
  backing = 2
) {
  return ink
    .lineStyle(width + backing, 0x030a14, alpha)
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
  const scout = ship.enemyType === 'scout';
  // The ink is behind the hull. Keep a sliver of light outside each wing,
  // even when a scout peels away or a diver changes its attack angle.
  const tip = scout ? 13 : dive ? 10 : 15;
  const root = scout ? 8.5 : dive ? 4 : 12;
  const top = scout ? -8 : -4;
  const bottom = scout ? -1 : dive ? 9 : 4;
  const colour = scout ? 0xffd0a6 : dive ? 0xff90a0 : 0xffc583;
  const c = Math.cos(ship.rotation),
    s = Math.sin(ship.rotation);
  for (let side = -1; side <= 1; side += 2) {
    drawRail(
      ink,
      ship.x + side * tip * c - top * s,
      ship.y + side * tip * s + top * c,
      ship.x + side * root * c - bottom * s,
      ship.y + side * root * s + bottom * c,
      colour,
      1,
      2,
      3
    );
  }
}
