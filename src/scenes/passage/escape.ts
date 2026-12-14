import { flightX, combatWidth } from '@/utils/flightFrame';
import type Phaser from 'phaser';
import { audioManager } from '@/systems/AudioManager';
import { ease } from '@/systems/flight/passage';

// Fly through the gaps between broken solar collectors. A missed opening only costs the bonus.
export function collapsingSails(scene: Phaser.Scene, glide: boolean) {
  const sails = [-1, 1].map((side) =>
    scene.add
      .image(0, 0, 'frontier', '0')
      .setDepth(3)
      .setTint(0xffc07d)
      .setFlipX(side < 0)
  );
  let last = -1;
  return (t: number, x: number, y: number) => {
    const i = Math.floor(t / 3);
    const p = t / 3 - i;
    if (i >= 4) {
      for (const sail of sails) sail.setVisible(false);
      return false;
    }
    const lane = [0.35, 0.61, 0.41, 0.68][i];
    const w = combatWidth(scene.scale),
      h = scene.scale.height;
    const span = Math.min(w, h);
    const gap = Math.max(0.12 * w, 0.2 * span);
    const cy = h * (glide ? 1.55 * p - 0.24 : 0.6);
    sails.forEach((v, j) =>
      v
        .setPosition(flightX(scene.scale, lane) + (gap + 0.46 * span) * (j ? 1 : -1), cy)
        .setDisplaySize(span, span * 0.42)
        .setAngle(glide ? (j ? 1 : -1) * (p - 0.5) * 25 : 0)
        .setAlpha(ease(6 * p) * ease(6 * (1 - p)))
    );
    if (i === last || (glide ? cy < y * h : p < 0.66)) return false;
    last = i;
    if (Math.abs(x - lane) * w > gap) return false;
    audioManager.playDiscoveryNote([0, 4, 7, 12][i], 1);
    return true;
  };
}
