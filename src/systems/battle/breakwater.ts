import { drawRail } from './markers';
import type Phaser from 'phaser';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import { combatWidth } from '@/utils/flightFrame';
import { audioManager } from '../AudioManager';
import type { ConvoyContext } from './contracts';

// The first rescue attempt opens a rolling lane along the convoy's course.
// The same bounds drive the friendly rails and enemy projectile absorption.
export function lifeline(
  ink: Phaser.GameObjects.Graphics,
  shots: readonly EnemyBullet[],
  centre: number,
  length: number,
  vertical: boolean,
  strength: number
) {
  const edge = centre - 42;
  ink.fillStyle(0x7affed, 0.12 * strength);
  if (vertical) ink.fillRect(edge, 0, 84, length);
  else ink.fillRect(0, edge, length, 84);
  for (let side = -1; side <= 1; side += 2) {
    const n = centre + side * 42;
    if (vertical) drawRail(ink, n, 0, n, length, 0x7affed, 0.7 * strength);
    else drawRail(ink, 0, n, length, n, 0x7affed, 0.7 * strength);
  }
  for (const shot of shots) {
    if (!shot.active || Math.abs((vertical ? shot.x : shot.y) - centre) >= 42) continue;
    const along = vertical ? shot.y : shot.x;
    if (along >= 0 && along <= length) shot.kill();
  }
}

export function convoyX(width: number, side: number, t: number) {
  return width * 0.5 - side * Math.min(width * 0.21, 370) + Math.sin(t * 0.6) * Math.min(55, width * 0.08);
}
// A passing ship or collapsing station screens one scheduled rescue.
// The lit lane is the actual projectile shadow. Never add a damaging body.
export function breakwater(s: ConvoyContext, carrier: boolean) {
  const parts = Array.from({ length: carrier ? 1 : 4 }, () =>
    s.scene.add
      .image(0, 0, carrier ? 'command' : 'frontier', '1')
      .setDepth(-3)
      .setVisible(false)
  );
  let beat = 0;
  return {
    start() {
      beat = 0;
    },
    draw(t: number, side: number, drift: boolean, ink: Phaser.GameObjects.Graphics, shots: EnemyBullet[]) {
      const { scale } = s.scene,
        w = combatWidth(scale),
        h = scale.height;
      const age = drift ? t : 5;
      const x = convoyX(w, side, t);
      const y = h * (0.26 + 0.04 * age);
      const width = Math.min(w * 0.32, 260);
      const fade = Math.min(1, t, 10.5 - t);
      for (let i = 0; i < parts.length; i++) {
        const n = carrier ? 0 : i - 1.5;
        const span = carrier ? width : width * 0.3;
        parts[i]
          .setVisible(true)
          .setAngle(n * (12 + age * 6))
          .setDisplaySize(span, span * 0.7)
          .setPosition(x + n * width * (0.23 + age * 0.04), y + n * age * 3)
          .setAlpha(0.63 * fade);
      }
      if (t >= beat + 2 && beat < 8) {
        const offset = side * (beat % 4 ? 1 : -1) * width * 0.36;
        beat += 2;
        if (drift) s.effectsManager.createGrazeSpark(x + offset, y);
        audioManager.playDiscoveryNote(carrier ? 2 : -14, 0.26, 0, 'triangle', (2 * x) / w - 1);
      }
      if (fade < 0.5) return;
      const edge = width * 0.29;
      const length = h * 0.9 - y;
      ink.fillStyle(0x7affed, 0.075 * fade).fillRect(x - edge, y, 2 * edge, length);
      for (let dir = -1; dir <= 1; dir += 2) {
        const px = x + edge * dir;
        drawRail(ink, px, y, px, h * 0.9, 0x7affed, 0.64 * fade);
        const mark = y + length * ((age * 0.35) % 1);
        ink.lineStyle(3, 0xa7fff6, 0.76 * fade).lineBetween(px, mark, px, Math.min(h * 0.9, mark + length * 0.1));
      }
      for (const b of shots) if (b.active && Math.abs(b.x - x) < edge && b.y >= y && b.y <= h * 0.9) b.kill();
    },
    hide() {
      for (const p of parts) p.setVisible(false);
    },
  };
}
