import type Phaser from 'phaser';
import { colorToHexString } from '../colorUtils';
import { withCanvasTexture } from '../generatedTexture';

const DENSITY = 4;
/** Painted canvas, halo included. The pickup's Arcade body stays `POWER_UP_BODY_SIZE` square. */
const SIZE = 44;
export const POWER_UP_BODY_SIZE = 20;
export const POWER_UP_TINTS = {
  health: 0x5dffa0,
  shield: 0x9cd6ff,
  rapidfire: 0xffe066,
};
type PowerUpKind = keyof typeof POWER_UP_TINTS;

/** Recessed display between brushed metal clamps. The side cells cast the only bloom. */
function paintCargo(c: CanvasRenderingContext2D, kind: PowerUpKind) {
  const accent = colorToHexString(POWER_UP_TINTS[kind]);
  c.translate(SIZE / 2 - 10, SIZE / 2 - 10);
  const metal = c.createLinearGradient(0, 0, 6, 20);
  metal.addColorStop(0, '#e3f2ff');
  metal.addColorStop(0.24, '#526780');
  metal.addColorStop(0.5, '#162736');
  metal.addColorStop(0.84, '#889aab');
  metal.addColorStop(1, '#243047');
  c.fillStyle = '#06101b';
  // The casing is part of the silhouette, even without the coloured halo.
  c.beginPath();
  if (kind === 'shield') {
    c.moveTo(-3, 2);
    c.lineTo(10, -2);
    c.lineTo(23, 2);
    c.lineTo(21, 16);
    c.lineTo(10, 24);
    c.lineTo(-1, 16);
  } else if (kind === 'rapidfire') {
    c.moveTo(10, -4);
    c.lineTo(24, 10);
    c.lineTo(10, 24);
    c.lineTo(-4, 10);
  } else {
    c.rect(1, -2, 18, 24);
    c.rect(-4, 1, 28, 18);
  }
  c.closePath();
  c.strokeStyle = accent;
  c.lineWidth = 1.4;
  c.stroke();
  c.fill();
  c.fillStyle = metal;
  c.fillRect(3, 0, 14, 19);
  c.fillRect(-2, 3, 24, 14);
  c.fillStyle = '#081720';
  c.fillRect(2, 2, 16, 16);
  c.shadowColor = accent;
  c.shadowBlur = 6 * DENSITY;
  c.fillStyle = accent;
  for (const x of [-1, 19]) {
    c.fillRect(x, 4, 2, 7);
    c.fillRect(x, 12, 2, 3);
  }
  c.shadowBlur = 2 * DENSITY;
  c.fillStyle = '#f6ffff';
  c.strokeStyle = accent;
  c.translate(10, 10);
  c.scale(1.25, 1.25);
  c.translate(-10, -10);
  GLYPHS[kind](c);
}

const GLYPHS: Record<PowerUpKind, (context: CanvasRenderingContext2D) => void> = {
  health: (context) => {
    context.fillRect(8.8, 5.5, 2.4, 9);
    context.fillRect(5.5, 8.8, 9, 2.4);
  },
  shield: (context) => {
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(10, 5);
    context.lineTo(14.2, 6.8);
    context.lineTo(13.6, 10.8);
    context.lineTo(10, 15);
    context.lineTo(6.4, 10.8);
    context.lineTo(5.8, 6.8);
    context.closePath();
    context.stroke();
  },
  rapidfire: (context) => {
    context.beginPath();
    context.moveTo(11.6, 4.5);
    context.lineTo(6.8, 10.6);
    context.lineTo(9.8, 10.6);
    context.lineTo(8.4, 15.5);
    context.lineTo(13.3, 9.3);
    context.lineTo(10.3, 9.3);
    context.lineTo(12.6, 4.5);
    context.closePath();
    context.fill();
  },
};

export function ensurePowerUpTextures(scene: Phaser.Scene): void {
  for (const kind of Object.keys(POWER_UP_TINTS) as PowerUpKind[]) {
    withCanvasTexture(scene, `powerup-${kind}`, SIZE, SIZE, (context) => paintCargo(context, kind), DENSITY);
  }
}
